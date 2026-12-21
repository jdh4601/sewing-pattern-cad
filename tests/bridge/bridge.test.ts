// @vitest-environment node
import { Buffer } from 'node:buffer';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import type { AssistContext } from '../../src/core/assist/types';
import {
  FIXTURE_CLI,
  startTestBridge,
  VALID_EDITOR_ORIGIN,
  type RunningBridge,
} from './bridgeHarness';

const KOREAN_CHAR = /[가-힣]/;

function sampleContext(request = '여기 5 mm 바깥으로'): AssistContext {
  return {
    request,
    targets: [
      { kind: 'point', id: 'front-hip', pieceId: 'front', description: '앞판 · 엉덩이 옆점 · 수식점 · 보정 0 mm' },
    ],
    references: [
      { kind: 'segment', id: 'back-side-upper', pieceId: 'back', description: '뒤판 · 위쪽 옆선 · 외곽선' },
    ],
    clarifications: [],
  };
}

describe('local CLI bridge security and protocol (PRD §7 R17, §7.3, PLAN §10 task 32)', () => {
  let sharedBridge: RunningBridge | undefined;

  async function getEvalBridge(): Promise<RunningBridge> {
    sharedBridge ??= await startTestBridge({ cliPath: FIXTURE_CLI.eval });
    return sharedBridge;
  }

  afterAll(async () => {
    await sharedBridge?.stop();
    sharedBridge = undefined;
  });

  it('answers GET /health with { ok: true } when given the one-time Bearer token', async () => {
    const bridge = await getEvalBridge();
    const res = await fetch(`${bridge.url}/health`, {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${bridge.token}`,
        Origin: VALID_EDITOR_ORIGIN,
      },
    });
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true });
  });

  it('rejects missing or wrong Bearer token with 401 and error code auth', async () => {
    const bridge = await getEvalBridge();
    const payload = JSON.stringify({ context: sampleContext() });

    const headerCases: readonly Record<string, string>[] = [
      { 'Content-Type': 'application/json', Origin: VALID_EDITOR_ORIGIN },
      {
        'Content-Type': 'application/json',
        Origin: VALID_EDITOR_ORIGIN,
        Authorization: 'Bearer definitely-wrong-token',
      },
    ];

    for (const headers of headerCases) {
      const res = await fetch(`${bridge.url}/assist`, { method: 'POST', headers, body: payload });
      expect(res.status).toBe(401);
      const body = (await res.json()) as { ok: boolean; error?: { code: string; message: string } };
      expect(body.ok).toBe(false);
      expect(body.error?.code).toBe('auth');
      expect(body.error?.message).toMatch(KOREAN_CHAR);
    }

    const healthNoAuth = await fetch(`${bridge.url}/health`, {
      method: 'GET',
      headers: { Origin: VALID_EDITOR_ORIGIN },
    });
    expect(healthNoAuth.status).toBe(401);
  });

  it('rejects foreign Origin on POST and CORS preflight OPTIONS even with a valid token', async () => {
    const bridge = await getEvalBridge();
    const foreignOrigin = 'https://evil.example';

    const postRes = await fetch(`${bridge.url}/assist`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${bridge.token}`,
        Origin: foreignOrigin,
      },
      body: JSON.stringify({ context: sampleContext() }),
    });
    expect(postRes.status).toBe(403);
    expect(postRes.headers.get('access-control-allow-origin')).not.toBe(foreignOrigin);
    expect(postRes.headers.get('access-control-allow-origin')).not.toBe('*');

    const preflightRes = await fetch(`${bridge.url}/assist`, {
      method: 'OPTIONS',
      headers: {
        Origin: foreignOrigin,
        'Access-Control-Request-Method': 'POST',
        'Access-Control-Request-Headers': 'Authorization, Content-Type',
      },
    });
    expect(preflightRes.headers.get('access-control-allow-origin')).not.toBe(foreignOrigin);
    expect(preflightRes.headers.get('access-control-allow-origin')).not.toBe('*');
  });

  it('rejects request bodies larger than 64 KB', async () => {
    const bridge = await getEvalBridge();
    const oversizedRequest = '가'.repeat(24_000); // > 72 KB in UTF-8
    const payload = JSON.stringify({ context: sampleContext(oversizedRequest) });
    expect(Buffer.byteLength(payload, 'utf8')).toBeGreaterThan(64 * 1024);

    const res = await fetch(`${bridge.url}/assist`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${bridge.token}`,
        Origin: VALID_EDITOR_ORIGIN,
      },
      body: payload,
    });
    expect([400, 413]).toContain(res.status);
    const body = (await res.json()) as { ok: boolean; error?: { code: string; message: string } };
    expect(body.ok).toBe(false);
    expect(body.error?.code).toBe('bad-request');
  });

  it('passes shell metacharacters only via stdin without invoking a shell or creating files', async () => {
    const bridge = await getEvalBridge();
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'pattern-cad-bridge-sec-'));
    const subshellTarget = path.join(tmpDir, 'pwn-subshell');
    const backtickTarget = path.join(tmpDir, 'pwn-backtick');
    const rmTarget = path.join(tmpDir, 'keep-me');
    fs.writeFileSync(rmTarget, 'intact', 'utf8');

    try {
      const hostileRequest = [
        'SHELL_METACHAR_PROBE',
        `$(touch ${subshellTarget});`,
        `rm -rf ${rmTarget};`,
        `\`touch ${backtickTarget}\``,
      ].join(' ');

      const res = await fetch(`${bridge.url}/assist`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${bridge.token}`,
          Origin: VALID_EDITOR_ORIGIN,
        },
        body: JSON.stringify({ context: sampleContext(hostileRequest) }),
      });

      expect(res.status).toBe(200);
      const body = (await res.json()) as { ok: boolean; reply?: { kind: string; reason?: string } };
      expect(body.ok).toBe(true);
      expect(body.reply?.kind).toBe('cannot');
      expect(fs.existsSync(subshellTarget)).toBe(false);
      expect(fs.existsSync(backtickTarget)).toBe(false);
      expect(fs.existsSync(rmTarget)).toBe(true);
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  it('returns error code timeout when the CLI exceeds the timeout limit', async () => {
    const bridge = await startTestBridge({ cliPath: FIXTURE_CLI.timeout, timeoutMs: 250 });
    try {
      const res = await fetch(`${bridge.url}/assist`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${bridge.token}`,
          Origin: VALID_EDITOR_ORIGIN,
        },
        body: JSON.stringify({ context: sampleContext() }),
      });
      const body = (await res.json()) as { ok: boolean; error?: { code: string; message: string } };
      expect(body.ok).toBe(false);
      expect(body.error?.code).toBe('timeout');
      expect(body.error?.message).toMatch(KOREAN_CHAR);
    } finally {
      await bridge.stop();
    }
  });

  it('returns error code invalid-reply when the CLI prints non-JSON garbage or invalid schema', async () => {
    for (const cliPath of [FIXTURE_CLI.garbage, FIXTURE_CLI.badSchema]) {
      const bridge = await startTestBridge({ cliPath });
      try {
        const res = await fetch(`${bridge.url}/assist`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${bridge.token}`,
            Origin: VALID_EDITOR_ORIGIN,
          },
          body: JSON.stringify({ context: sampleContext() }),
        });
        const body = (await res.json()) as { ok: boolean; error?: { code: string; message: string } };
        expect(body.ok).toBe(false);
        expect(body.error?.code).toBe('invalid-reply');
        expect(body.error?.message).toMatch(KOREAN_CHAR);
      } finally {
        await bridge.stop();
      }
    }
  });
});
