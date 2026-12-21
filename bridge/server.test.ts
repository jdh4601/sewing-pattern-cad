// @vitest-environment node
import { Buffer } from 'node:buffer';
import { chmodSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import process from 'node:process';
import { Readable } from 'node:stream';

import { afterEach, describe, expect, it } from 'vitest';

import type { AssistContext } from './protocol.ts';
import {
  createBridgeHandler,
  startBridge,
  type BridgeHandle,
  type BridgeHandlerHandle,
} from './server.ts';

const sampleContext: AssistContext = {
  request: '여기 5 mm 바깥으로',
  targets: [
    {
      kind: 'point',
      id: 'front-hip',
      pieceId: 'front',
      description: '앞판 · 엉덩이 옆점 · 수식점 · 바깥 = X+',
    },
  ],
  references: [
    {
      kind: 'segment',
      id: 'back-side-upper',
      pieceId: 'back',
      description: '뒤판 · 외곽선 · 곡선',
    },
  ],
  clarifications: [],
};

const cleanupDirs: string[] = [];
const activeBridges: BridgeHandle[] = [];

function createFakeCli(scriptBody: string): string {
  const dir = mkdtempSync(join(tmpdir(), 'pattern-cad-bridge-test-'));
  cleanupDirs.push(dir);
  const scriptPath = join(dir, 'fake-claude.mjs');
  writeFileSync(scriptPath, `#!/usr/bin/env node\n${scriptBody}\n`, 'utf8');
  chmodSync(scriptPath, 0o755);
  return scriptPath;
}

interface DispatchResponse {
  status: number;
  headers: Record<string, string>;
  body: string;
  json(): unknown;
}

function dispatch(
  bridge: BridgeHandlerHandle,
  init: { method?: string; path: string; headers?: Record<string, string>; body?: string },
): Promise<DispatchResponse> {
  return new Promise(resolve => {
    const rawHeaders: Record<string, string> = {};
    for (const [k, v] of Object.entries(init.headers ?? {})) {
      rawHeaders[k.toLowerCase()] = v;
    }

    const reqStream = new Readable({
      read() {
        if (init.body !== undefined) this.push(Buffer.from(init.body, 'utf8'));
        this.push(null);
      },
    });
    const req = Object.assign(reqStream, {
      method: init.method ?? 'GET',
      url: init.path,
      headers: rawHeaders,
    }) as unknown as IncomingMessage;

    const resHeaders: Record<string, string> = {};
    let status = 200;
    const chunks: Buffer[] = [];
    const res = {
      setHeader(name: string, value: string | number | readonly string[]) {
        resHeaders[name.toLowerCase()] = Array.isArray(value) ? value.join(', ') : String(value);
      },
      writeHead(code: number, headers?: Record<string, string | number>) {
        status = code;
        if (headers) {
          for (const [k, v] of Object.entries(headers)) resHeaders[k.toLowerCase()] = String(v);
        }
        return res;
      },
      end(chunk?: string | Buffer) {
        if (chunk !== undefined) {
          chunks.push(typeof chunk === 'string' ? Buffer.from(chunk, 'utf8') : chunk);
        }
        const text = Buffer.concat(chunks).toString('utf8');
        resolve({
          status,
          headers: resHeaders,
          body: text,
          json: () => JSON.parse(text) as unknown,
        });
      },
    } as unknown as ServerResponse;

    bridge.handle(req, res);
  });
}

afterEach(async () => {
  while (activeBridges.length > 0) {
    const bridge = activeBridges.pop()!;
    await bridge.close();
  }
  while (cleanupDirs.length > 0) {
    rmSync(cleanupDirs.pop()!, { recursive: true, force: true });
  }
});

describe('local assist bridge (task 32)', () => {
  it('binds on 127.0.0.1 only and generates a random token at startup', async () => {
    const first = await startBridge({ port: 0 });
    activeBridges.push(first);
    const second = await startBridge({ port: 0 });
    activeBridges.push(second);

    expect(first.host).toBe('127.0.0.1');
    expect(first.port).toBeGreaterThan(0);
    expect(first.url).toBe(`http://127.0.0.1:${first.port}`);
    expect(first.token.length).toBeGreaterThanOrEqual(24);
    expect(second.token).not.toBe(first.token);
  });

  it('requires Bearer token on GET /health and answers { ok: true } when authorized', async () => {
    const bridge = createBridgeHandler();

    const noAuth = await dispatch(bridge, { path: '/health' });
    expect(noAuth.status).toBe(401);
    expect(noAuth.json()).toMatchObject({ ok: false, error: { code: 'auth' } });

    const wrongAuth = await dispatch(bridge, {
      path: '/health',
      headers: { Authorization: 'Bearer wrong-token' },
    });
    expect(wrongAuth.status).toBe(401);
    expect(wrongAuth.json()).toMatchObject({ ok: false, error: { code: 'auth' } });

    const okRes = await dispatch(bridge, {
      path: '/health',
      headers: { Authorization: `Bearer ${bridge.token}` },
    });
    expect(okRes.status).toBe(200);
    expect(okRes.json()).toEqual({ ok: true });
  });

  it('allows CORS for configured editor origins and rejects foreign origins', async () => {
    const bridge = createBridgeHandler();

    for (const origin of ['http://localhost:5173', 'http://localhost:4173']) {
      const preflight = await dispatch(bridge, {
        method: 'OPTIONS',
        path: '/assist',
        headers: { Origin: origin },
      });
      expect(preflight.status).toBe(204);
      expect(preflight.headers['access-control-allow-origin']).toBe(origin);
    }

    const badPreflight = await dispatch(bridge, {
      method: 'OPTIONS',
      path: '/assist',
      headers: { Origin: 'https://evil.example' },
    });
    expect(badPreflight.status).toBe(403);
    expect(badPreflight.headers['access-control-allow-origin']).toBeUndefined();

    const badHealth = await dispatch(bridge, {
      path: '/health',
      headers: {
        Origin: 'https://evil.example',
        Authorization: `Bearer ${bridge.token}`,
      },
    });
    expect(badHealth.status).toBe(403);
    expect(badHealth.json()).toMatchObject({ ok: false, error: { code: 'auth' } });
  });

  it('enforces 64 KB body size limit and validates JSON body shape', async () => {
    const bridge = createBridgeHandler();
    const headers = {
      Authorization: `Bearer ${bridge.token}`,
      'Content-Type': 'application/json',
    };

    const tooBig = 'x'.repeat(65 * 1024);
    const bigRes = await dispatch(bridge, {
      method: 'POST',
      path: '/assist',
      headers,
      body: JSON.stringify({ context: { ...sampleContext, request: tooBig } }),
    });
    expect(bigRes.status).toBe(413);
    expect(bigRes.json()).toMatchObject({ ok: false, error: { code: 'bad-request' } });

    const badJson = await dispatch(bridge, {
      method: 'POST',
      path: '/assist',
      headers,
      body: '{ broken',
    });
    expect(badJson.status).toBe(400);
    expect(badJson.json()).toMatchObject({ ok: false, error: { code: 'bad-request' } });

    const missingContext = await dispatch(bridge, {
      method: 'POST',
      path: '/assist',
      headers,
      body: JSON.stringify({ hello: 'world' }),
    });
    expect(missingContext.status).toBe(400);
    expect(missingContext.json()).toMatchObject({ ok: false, error: { code: 'bad-request' } });
  });

  it('spawns CLI with exact argument array, passes prompt on stdin without shell, and returns structured_output', async () => {
    const fakeCli = createFakeCli(`
      import { readFileSync } from 'node:fs';
      const args = process.argv.slice(2);
      const stdin = readFileSync(0, 'utf8');
      const hasRequiredArgs =
        args[0] === '-p' &&
        args[1] === '--model' && args[2] === 'sonnet' &&
        args[3] === '--output-format' && args[4] === 'json' &&
        args[5] === '--json-schema' && typeof args[6] === 'string' && args[6].startsWith('{') &&
        args[7] === '--tools' && args[8] === '' &&
        args[9] === '--strict-mcp-config' &&
        args[10] === '--no-session-persistence';
      if (!hasRequiredArgs) {
        console.error('unexpected args:', JSON.stringify(args));
        process.exit(2);
      }
      if (!stdin.includes('$(touch /tmp/should-not-run)')) {
        console.error('missing verbatim stdin');
        process.exit(3);
      }
      const out = {
        structured_output: {
          kind: 'commands',
          summary: '앞판 엉덩이 옆점 X 보정 +5 mm',
          commands: [{ type: 'offset_point', pointId: 'front-hip', axis: 'x', deltaMm: 5 }],
        },
      };
      process.stdout.write(JSON.stringify(out));
    `);

    const bridge = createBridgeHandler({ cliPath: fakeCli });
    const res = await dispatch(bridge, {
      method: 'POST',
      path: '/assist',
      headers: {
        Authorization: `Bearer ${bridge.token}`,
        'Content-Type': 'application/json',
        Origin: 'http://localhost:5173',
      },
      body: JSON.stringify({
        context: { ...sampleContext, request: '여기 5 mm 바깥으로 $(touch /tmp/should-not-run)' },
      }),
    });

    expect(res.status).toBe(200);
    expect(res.headers['access-control-allow-origin']).toBe('http://localhost:5173');
    expect(res.json()).toEqual({
      ok: true,
      reply: {
        kind: 'commands',
        summary: '앞판 엉덩이 옆점 X 보정 +5 mm',
        commands: [{ type: 'offset_point', pointId: 'front-hip', axis: 'x', deltaMm: 5 }],
      },
    });
  });

  it('falls back to parsing .result JSON when .structured_output is absent and enforces max 2 clarifications', async () => {
    const fakeCli = createFakeCli(`
      const out = {
        result: JSON.stringify({
          kind: 'question',
          question: '어느 점을 옮길까요?',
          options: [
            { label: '앞판 엉덩이 옆점', elementId: 'front-hip' },
            { label: '앞판 허리 옆점', elementId: null },
          ],
        }),
      };
      process.stdout.write(JSON.stringify(out));
    `);

    const bridge = createBridgeHandler({ cliPath: fakeCli });
    const headers = {
      Authorization: `Bearer ${bridge.token}`,
      'Content-Type': 'application/json',
    };

    const first = await dispatch(bridge, {
      method: 'POST',
      path: '/assist',
      headers,
      body: JSON.stringify({ context: sampleContext }),
    });
    expect(first.status).toBe(200);
    expect(first.json()).toEqual({
      ok: true,
      reply: {
        kind: 'question',
        question: '어느 점을 옮길까요?',
        options: [
          { label: '앞판 엉덩이 옆점', elementId: 'front-hip' },
          { label: '앞판 허리 옆점' },
        ],
      },
    });

    const capped = await dispatch(bridge, {
      method: 'POST',
      path: '/assist',
      headers,
      body: JSON.stringify({
        context: {
          ...sampleContext,
          clarifications: [
            { question: 'Q1', answer: 'A1' },
            { question: 'Q2', answer: 'A2' },
          ],
        },
      }),
    });
    expect(capped.status).toBe(200);
    expect(capped.json()).toMatchObject({ ok: true, reply: { kind: 'cannot' } });
  });

  it('maps timeout, cli-error, and invalid-reply cleanly', async () => {
    const slowCli = createFakeCli(`
      setTimeout(() => process.stdout.write('{}'), 10000);
    `);
    const slowBridge = createBridgeHandler({ cliPath: slowCli, timeoutMs: 120 });
    const timeoutRes = await dispatch(slowBridge, {
      method: 'POST',
      path: '/assist',
      headers: { Authorization: `Bearer ${slowBridge.token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ context: sampleContext }),
    });
    expect(timeoutRes.status).toBe(504);
    expect(timeoutRes.json()).toMatchObject({ ok: false, error: { code: 'timeout' } });

    const failingCli = createFakeCli(`
      console.error('auth failed');
      process.exit(1);
    `);
    const failBridge = createBridgeHandler({ cliPath: failingCli });
    const failRes = await dispatch(failBridge, {
      method: 'POST',
      path: '/assist',
      headers: { Authorization: `Bearer ${failBridge.token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ context: sampleContext }),
    });
    expect(failRes.status).toBe(502);
    expect(failRes.json()).toMatchObject({ ok: false, error: { code: 'cli-error' } });

    const invalidCli = createFakeCli(`
      process.stdout.write(JSON.stringify({ structured_output: { kind: 'unknown' } }));
    `);
    const invalidBridge = createBridgeHandler({ cliPath: invalidCli });
    const invalidRes = await dispatch(invalidBridge, {
      method: 'POST',
      path: '/assist',
      headers: { Authorization: `Bearer ${invalidBridge.token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ context: sampleContext }),
    });
    expect(invalidRes.status).toBe(502);
    expect(invalidRes.json()).toMatchObject({ ok: false, error: { code: 'invalid-reply' } });
  });

  it('uses ASSIST_BRIDGE_CLI env var when cliPath option is omitted', async () => {
    const fakeCli = createFakeCli(`
      process.stdout.write(JSON.stringify({
        structured_output: { kind: 'cannot', reason: '잠긴 축은 이동할 수 없습니다.' },
      }));
    `);
    const prev = process.env.ASSIST_BRIDGE_CLI;
    process.env.ASSIST_BRIDGE_CLI = fakeCli;
    try {
      const bridge = createBridgeHandler();
      const res = await dispatch(bridge, {
        method: 'POST',
        path: '/assist',
        headers: { Authorization: `Bearer ${bridge.token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ context: sampleContext }),
      });
      expect(res.status).toBe(200);
      expect(res.json()).toEqual({
        ok: true,
        reply: { kind: 'cannot', reason: '잠긴 축은 이동할 수 없습니다.' },
      });
    } finally {
      if (prev === undefined) delete process.env.ASSIST_BRIDGE_CLI;
      else process.env.ASSIST_BRIDGE_CLI = prev;
    }
  });

  it('uses ASSIST_BRIDGE_TIMEOUT_MS env var when positive integer and ignores invalid values', async () => {
    const slowCli = createFakeCli(`
      setTimeout(() => process.stdout.write('{}'), 10000);
    `);
    const prev = process.env.ASSIST_BRIDGE_TIMEOUT_MS;
    try {
      process.env.ASSIST_BRIDGE_TIMEOUT_MS = '120';
      const bridge = createBridgeHandler({ cliPath: slowCli });
      const res = await dispatch(bridge, {
        method: 'POST',
        path: '/assist',
        headers: { Authorization: `Bearer ${bridge.token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ context: sampleContext }),
      });
      expect(res.status).toBe(504);
      expect(res.json()).toMatchObject({ ok: false, error: { code: 'timeout' } });

      // Non-positive or non-integer values fall back to default (does not immediately time out).
      const fastCli = createFakeCli(`
        process.stdout.write(JSON.stringify({
          structured_output: { kind: 'cannot', reason: '불가' },
        }));
      `);
      for (const bad of ['0', '-50', 'abc', '12.5']) {
        process.env.ASSIST_BRIDGE_TIMEOUT_MS = bad;
        const okBridge = createBridgeHandler({ cliPath: fastCli });
        const okRes = await dispatch(okBridge, {
          method: 'POST',
          path: '/assist',
          headers: { Authorization: `Bearer ${okBridge.token}`, 'Content-Type': 'application/json' },
          body: JSON.stringify({ context: sampleContext }),
        });
        expect(okRes.status).toBe(200);
      }
    } finally {
      if (prev === undefined) delete process.env.ASSIST_BRIDGE_TIMEOUT_MS;
      else process.env.ASSIST_BRIDGE_TIMEOUT_MS = prev;
    }
  });
});
