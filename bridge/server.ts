// Local assist bridge (PRD §7.3 v0.3, PLAN §10 task 32).
// Node built-ins only; erasable TypeScript syntax so `node bridge/server.ts` runs directly.

import { Buffer } from 'node:buffer';
import { spawn } from 'node:child_process';
import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import process from 'node:process';
import { pathToFileURL } from 'node:url';

import {
  ASSIST_REPLY_JSON_SCHEMA,
  buildCliPrompt,
  parseAssistRequestBody,
  parseCliStdout,
  type BridgeErrorCode,
} from './protocol.ts';

export const DEFAULT_BRIDGE_HOST = '127.0.0.1' as const;
export const DEFAULT_BRIDGE_PORT = 8787;
export const DEFAULT_TIMEOUT_MS = 60_000;
export const MAX_BODY_BYTES = 64 * 1024;
export const DEFAULT_ALLOWED_ORIGINS = [
  'http://localhost:5173',
  'http://localhost:4173',
] as const;

const SERIALIZED_SCHEMA = JSON.stringify(ASSIST_REPLY_JSON_SCHEMA);

export interface BridgeOptions {
  port?: number;
  token?: string;
  cliPath?: string;
  timeoutMs?: number;
  allowedOrigins?: readonly string[];
}

export interface BridgeHandle {
  host: typeof DEFAULT_BRIDGE_HOST;
  port: number;
  url: string;
  token: string;
  close(): Promise<void>;
}

interface ResolvedBridgeConfig {
  port: number;
  token: string;
  cliPath: string;
  timeoutMs: number;
  allowedOrigins: ReadonlySet<string>;
}

function parseEnvPort(raw: string | undefined): number {
  if (!raw) return DEFAULT_BRIDGE_PORT;
  const parsed = Number.parseInt(raw, 10);
  return Number.isInteger(parsed) && parsed >= 0 && parsed <= 65535 ? parsed : DEFAULT_BRIDGE_PORT;
}

function parseEnvOrigins(raw: string | undefined): readonly string[] {
  if (!raw) return DEFAULT_ALLOWED_ORIGINS;
  const list = raw
    .split(',')
    .map(origin => origin.trim())
    .filter(origin => origin.length > 0);
  return list.length > 0 ? list : DEFAULT_ALLOWED_ORIGINS;
}

function parseEnvTimeout(raw: string | undefined): number {
  if (!raw) return DEFAULT_TIMEOUT_MS;
  const trimmed = raw.trim();
  if (!/^\d+$/.test(trimmed)) return DEFAULT_TIMEOUT_MS;
  const parsed = Number.parseInt(trimmed, 10);
  return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : DEFAULT_TIMEOUT_MS;
}

function resolveConfig(options: BridgeOptions = {}): ResolvedBridgeConfig {
  return {
    port: options.port ?? parseEnvPort(process.env.ASSIST_BRIDGE_PORT),
    token: options.token ?? randomBytes(24).toString('base64url'),
    cliPath: options.cliPath ?? process.env.ASSIST_BRIDGE_CLI ?? 'claude',
    timeoutMs: options.timeoutMs ?? parseEnvTimeout(process.env.ASSIST_BRIDGE_TIMEOUT_MS),
    allowedOrigins: new Set(options.allowedOrigins ?? parseEnvOrigins(process.env.ASSIST_BRIDGE_ORIGINS)),
  };
}

function sha256(value: string): Buffer {
  return createHash('sha256').update(value, 'utf8').digest();
}

function isAuthorized(req: IncomingMessage, expectedToken: string): boolean {
  const header = req.headers.authorization;
  if (typeof header !== 'string' || !header.startsWith('Bearer ')) return false;
  const provided = header.slice('Bearer '.length);
  if (provided.length === 0) return false;
  return timingSafeEqual(sha256(provided), sha256(expectedToken));
}

function sendJson(res: ServerResponse, status: number, payload: unknown): void {
  const body = JSON.stringify(payload);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(body),
    'Cache-Control': 'no-store',
  });
  res.end(body);
}

function sendError(res: ServerResponse, status: number, code: BridgeErrorCode, message: string): void {
  sendJson(res, status, { ok: false, error: { code, message } });
}

function applyCorsAndCheckOrigin(
  req: IncomingMessage,
  res: ServerResponse,
  allowedOrigins: ReadonlySet<string>,
): boolean {
  const origin = req.headers.origin;
  if (origin === undefined) return true;
  if (!allowedOrigins.has(origin)) {
    sendError(res, 403, 'auth', '허용되지 않은 출처(Origin)의 요청입니다.');
    return false;
  }
  res.setHeader('Access-Control-Allow-Origin', origin);
  res.setHeader('Vary', 'Origin');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Authorization, Content-Type');
  return true;
}

type BodyReadResult =
  | { ok: true; text: string }
  | { ok: false; status: number; message: string };

function readLimitedBody(req: IncomingMessage, maxBytes: number): Promise<BodyReadResult> {
  return new Promise(resolve => {
    const chunks: Buffer[] = [];
    let total = 0;
    let settled = false;

    const finish = (result: BodyReadResult) => {
      if (settled) return;
      settled = true;
      resolve(result);
    };

    req.on('data', (chunk: Buffer) => {
      total += chunk.length;
      if (total > maxBytes) {
        req.pause();
        finish({ ok: false, status: 413, message: '요청 본문이 너무 큽니다 (최대 64 KB).' });
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => finish({ ok: true, text: Buffer.concat(chunks).toString('utf8') }));
    req.on('error', () => finish({ ok: false, status: 400, message: '요청 본문을 읽지 못했습니다.' }));
  });
}

type CliRunResult =
  | { ok: true; stdout: string }
  | { ok: false; status: number; code: 'timeout' | 'cli-error'; message: string };

function runClaudeCli(
  cliPath: string,
  prompt: string,
  timeoutMs: number,
  req: IncomingMessage,
): Promise<CliRunResult> {
  return new Promise(resolve => {
    const args = [
      '-p',
      '--model',
      'sonnet',
      '--output-format',
      'json',
      '--json-schema',
      SERIALIZED_SCHEMA,
      '--tools',
      '',
      '--strict-mcp-config',
      '--no-session-persistence',
    ];

    const child = spawn(cliPath, args, { shell: false, stdio: ['pipe', 'pipe', 'pipe'] });
    const stdoutChunks: Buffer[] = [];
    const stderrChunks: Buffer[] = [];
    let settled = false;

    const finish = (result: CliRunResult) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      req.off('close', onClientAbort);
      resolve(result);
    };

    const killChild = () => {
      try {
        child.kill('SIGKILL');
      } catch {
        // Child may already have exited.
      }
    };

    const onClientAbort = () => {
      if (!settled && req.destroyed) {
        killChild();
        finish({ ok: false, status: 502, code: 'cli-error', message: '요청이 취소되었습니다.' });
      }
    };
    req.on('close', onClientAbort);

    const timer = setTimeout(() => {
      killChild();
      finish({ ok: false, status: 504, code: 'timeout', message: '응답 시간이 초과되었습니다.' });
    }, timeoutMs);

    child.stdout.on('data', (chunk: Buffer) => stdoutChunks.push(chunk));
    child.stderr.on('data', (chunk: Buffer) => stderrChunks.push(chunk));
    child.stdin.on('error', () => {
      // Ignore EPIPE if child exits before stdin drains.
    });

    child.on('error', () => {
      finish({
        ok: false,
        status: 502,
        code: 'cli-error',
        message: 'Claude Code CLI를 실행할 수 없습니다. 설치 및 로그인 상태를 확인하세요.',
      });
    });

    child.on('close', exitCode => {
      if (exitCode !== 0) {
        const stderr = Buffer.concat(stderrChunks).toString('utf8').trim();
        const detail = stderr ? `Claude CLI 오류: ${stderr.slice(0, 200)}` : 'Claude CLI 실행에 실패했습니다.';
        finish({ ok: false, status: 502, code: 'cli-error', message: detail });
        return;
      }
      finish({ ok: true, stdout: Buffer.concat(stdoutChunks).toString('utf8') });
    });

    child.stdin.write(prompt, 'utf8');
    child.stdin.end();
  });
}

async function handleAssist(
  req: IncomingMessage,
  res: ServerResponse,
  config: ResolvedBridgeConfig,
): Promise<void> {
  const rawBody = await readLimitedBody(req, MAX_BODY_BYTES);
  if (!rawBody.ok) {
    sendError(res, rawBody.status, 'bad-request', rawBody.message);
    return;
  }

  let parsedJson: unknown;
  try {
    parsedJson = JSON.parse(rawBody.text);
  } catch {
    sendError(res, 400, 'bad-request', '올바른 JSON 형식이 아닙니다.');
    return;
  }

  const context = parseAssistRequestBody(parsedJson);
  if (!context) {
    sendError(res, 400, 'bad-request', '요청 문맥(context) 형식이 올바르지 않습니다.');
    return;
  }

  const cliResult = await runClaudeCli(config.cliPath, buildCliPrompt(context), config.timeoutMs, req);
  if (!cliResult.ok) {
    sendError(res, cliResult.status, cliResult.code, cliResult.message);
    return;
  }

  const parsedReply = parseCliStdout(cliResult.stdout, context.clarifications.length);
  if (!parsedReply.ok) {
    sendError(res, 502, parsedReply.code, parsedReply.message);
    return;
  }

  sendJson(res, 200, { ok: true, reply: parsedReply.reply });
}

function handleRequest(
  req: IncomingMessage,
  res: ServerResponse,
  config: ResolvedBridgeConfig,
): void {
  if (!applyCorsAndCheckOrigin(req, res, config.allowedOrigins)) return;

  const method = req.method ?? 'GET';
  const pathname = new URL(req.url ?? '/', 'http://127.0.0.1').pathname;

  if (method === 'OPTIONS') {
    res.writeHead(204);
    res.end();
    return;
  }

  if (!isAuthorized(req, config.token)) {
    sendError(res, 401, 'auth', '브리지 토큰이 올바르지 않습니다.');
    return;
  }

  if (method === 'GET' && pathname === '/health') {
    sendJson(res, 200, { ok: true });
    return;
  }

  if (method === 'POST' && pathname === '/assist') {
    void handleAssist(req, res, config);
    return;
  }

  sendError(res, 404, 'bad-request', '지원하지 않는 경로입니다.');
}

export interface BridgeHandlerHandle {
  token: string;
  handle: (req: IncomingMessage, res: ServerResponse) => void;
}

/** Creates the HTTP request handler with resolved config (injectable for sandboxed tests). */
export function createBridgeHandler(options: BridgeOptions = {}): BridgeHandlerHandle {
  const config = resolveConfig(options);
  return {
    token: config.token,
    handle: (req, res) => handleRequest(req, res, config),
  };
}

/** Starts the local assist bridge on 127.0.0.1 only. */
export function startBridge(options: BridgeOptions = {}): Promise<BridgeHandle> {
  const config = resolveConfig(options);
  const server = createServer((req, res) => handleRequest(req, res, config));

  return new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(config.port, DEFAULT_BRIDGE_HOST, () => {
      server.off('error', reject);
      const addr = server.address() as AddressInfo;
      resolve({
        host: DEFAULT_BRIDGE_HOST,
        port: addr.port,
        url: `http://${DEFAULT_BRIDGE_HOST}:${addr.port}`,
        token: config.token,
        close: () =>
          new Promise<void>((done, fail) => {
            server.close(err => (err ? fail(err) : done()));
          }),
      });
    });
  });
}

function isMainModule(): boolean {
  const entry = process.argv[1];
  return entry !== undefined && import.meta.url === pathToFileURL(entry).href;
}

if (isMainModule()) {
  const handle = await startBridge();
  console.log(`sewing-pattern-cad assist bridge running at ${handle.url}`);
  console.log(`Token: ${handle.token}`);
  const shutdown = () => {
    void handle.close().finally(() => process.exit(0));
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}
