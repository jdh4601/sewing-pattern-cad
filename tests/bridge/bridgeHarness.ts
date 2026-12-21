import { spawn, type ChildProcess } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';
import { NotImplementedError } from '../../src/core/notImplemented';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export const BRIDGE_SERVER_PATH = path.resolve(__dirname, '../../bridge/server.ts');
export const VALID_EDITOR_ORIGIN = 'http://localhost:5173';

export const FIXTURE_CLI = {
  eval: path.resolve(__dirname, 'fixtures/fake-cli-eval.mjs'),
  timeout: path.resolve(__dirname, 'fixtures/fake-cli-timeout.mjs'),
  garbage: path.resolve(__dirname, 'fixtures/fake-cli-garbage.mjs'),
  badSchema: path.resolve(__dirname, 'fixtures/fake-cli-bad-schema.mjs'),
} as const;

export interface RunningBridge {
  url: string;
  port: number;
  token: string;
  stop(): Promise<void>;
}

export interface StartBridgeOptions {
  cliPath: string;
  timeoutMs?: number;
}

export function parseBridgeStartup(output: string): { url: string; port: number; token: string } | null {
  const urlMatch = output.match(/https?:\/\/(?:127\.0\.0\.1|localhost):(\d+)/);
  if (!urlMatch?.[1]) return null;
  const port = Number(urlMatch[1]);
  if (!Number.isInteger(port) || port <= 0) return null;

  const tokenMatch =
    output.match(/"token"\s*:\s*"([^"]{8,})"/) ??
    output.match(/(?:token|토큰)\s*[:=]\s*([A-Za-z0-9._~+/=-]{8,})/i) ??
    output.match(/Bearer\s+([A-Za-z0-9._~+/=-]{8,})/);
  if (!tokenMatch?.[1]) return null;

  return { url: `http://127.0.0.1:${port}`, port, token: tokenMatch[1] };
}

function isBridgeStub(): boolean {
  const source = new TextDecoder().decode(fs.readFileSync(BRIDGE_SERVER_PATH));
  return source.includes('NotImplementedError');
}

function terminateChild(child: ChildProcess): Promise<void> {
  if (child.exitCode !== null || child.signalCode !== null) return Promise.resolve();
  return new Promise((resolve) => {
    const killTimer = globalThis.setTimeout(() => {
      if (child.exitCode === null) child.kill('SIGKILL');
    }, 2000);
    child.once('exit', () => {
      globalThis.clearTimeout(killTimer);
      resolve();
    });
    child.kill('SIGTERM');
  });
}

/**
 * Starts bridge/server.ts on an ephemeral 127.0.0.1 port with an injectable fake CLI.
 * Throws NotImplementedError while bridge/server.ts is still the task-32 contract stub.
 */
export async function startTestBridge(options: StartBridgeOptions): Promise<RunningBridge> {
  if (isBridgeStub()) {
    throw new NotImplementedError('bridge/server.ts (PLAN §10 task 32)');
  }

  const env: Record<string, string | undefined> = {
    ...process.env,
    ASSIST_BRIDGE_CLI: options.cliPath,
    ASSIST_BRIDGE_PORT: '0',
    PORT: '0',
  };
  if (options.timeoutMs !== undefined) {
    env.ASSIST_BRIDGE_TIMEOUT_MS = String(options.timeoutMs);
  }

  const child = spawn(process.execPath, [BRIDGE_SERVER_PATH], {
    env,
    stdio: ['ignore', 'pipe', 'pipe'],
  });

  let stdout = '';
  let stderr = '';

  const info = await new Promise<{ url: string; port: number; token: string }>((resolve, reject) => {
    let settled = false;
    const finish = (fn: () => void) => {
      if (settled) return;
      settled = true;
      globalThis.clearTimeout(timer);
      fn();
    };

    const timer = globalThis.setTimeout(() => {
      void terminateChild(child).finally(() => {
        finish(() => reject(new Error(`Bridge startup timed out.\nstdout: ${stdout}\nstderr: ${stderr}`)));
      });
    }, 5000);

    child.stdout?.on('data', (chunk: { toString(enc?: string): string }) => {
      stdout += chunk.toString('utf8');
      const parsed = parseBridgeStartup(stdout);
      if (parsed) finish(() => resolve(parsed));
    });

    child.stderr?.on('data', (chunk: { toString(enc?: string): string }) => {
      stderr += chunk.toString('utf8');
    });

    child.once('error', (err) => finish(() => reject(err)));

    child.once('exit', (code, signal) => {
      if (stderr.includes('NotImplementedError')) {
        finish(() => reject(new NotImplementedError('bridge/server.ts (PLAN §10 task 32)')));
        return;
      }
      finish(() =>
        reject(
          new Error(
            `Bridge exited before listening (code=${String(code)}, signal=${String(signal)}).\nstdout: ${stdout}\nstderr: ${stderr}`,
          ),
        ),
      );
    });
  });

  return {
    ...info,
    stop: () => terminateChild(child),
  };
}
