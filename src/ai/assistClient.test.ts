import { describe, expect, it, vi } from 'vitest';

import { AssistElementKind, type AssistContext } from '../core/assist/types';
import {
  checkBridgeHealth,
  createBridgeAssistClient,
  describeAssistRequest,
} from './assistClient';

const sampleContext: AssistContext = {
  request: '여기 5 mm 바깥으로',
  targets: [
    {
      kind: AssistElementKind.Point,
      id: 'front-hip',
      pieceId: 'front',
      description: '앞판 · 엉덩이 옆점 · 수식점 · 바깥 = X+',
    },
  ],
  references: [
    {
      kind: AssistElementKind.Segment,
      id: 'back-side-upper',
      pieceId: 'back',
      description: '뒤판 · 외곽선 · 곡선',
    },
  ],
  clarifications: [],
};

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

describe('describeAssistRequest', () => {
  it('returns the exact JSON body sent to the local bridge without any token or API key', () => {
    const raw = describeAssistRequest(sampleContext);
    const parsed = JSON.parse(raw) as { context: AssistContext };

    expect(parsed).toEqual({ context: sampleContext });
    expect(raw).toContain('여기 5 mm 바깥으로');
    expect(raw).not.toContain('Bearer');
    expect(raw).not.toContain('sk-ant');
  });
});

describe('createBridgeAssistClient', () => {
  it('returns no-bridge immediately without calling fetch when url or token is missing', async () => {
    const fetchSpy = vi.fn();
    const noToken = createBridgeAssistClient({
      url: 'http://127.0.0.1:8787',
      token: '   ',
      fetch: fetchSpy as unknown as typeof fetch,
    });
    expect(await noToken.ask(sampleContext)).toMatchObject({
      ok: false,
      error: { code: 'no-bridge' },
    });

    const noUrl = createBridgeAssistClient({
      url: '',
      token: 'secret-token',
      fetch: fetchSpy as unknown as typeof fetch,
    });
    expect(await noUrl.ask(sampleContext)).toMatchObject({
      ok: false,
      error: { code: 'no-bridge' },
    });
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('POSTs { context } to /assist with Bearer token and validates the returned reply', async () => {
    const fetchSpy = vi.fn(async () =>
      jsonResponse({
        ok: true,
        reply: {
          kind: 'commands',
          summary: '앞판 엉덩이 옆점 X 보정 +5 mm',
          commands: [{ type: 'offset_point', pointId: 'front-hip', axis: 'x', deltaMm: 5 }],
        },
      }),
    );

    const controller = new AbortController();
    const client = createBridgeAssistClient({
      url: 'http://127.0.0.1:8787/',
      token: 'tok-123',
      fetch: fetchSpy as unknown as typeof fetch,
    });

    const outcome = await client.ask(sampleContext, controller.signal);
    expect(fetchSpy).toHaveBeenCalledTimes(1);
    const [url, init] = fetchSpy.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('http://127.0.0.1:8787/assist');
    expect(init.method).toBe('POST');
    expect(init.headers).toEqual({
      Authorization: 'Bearer tok-123',
      'Content-Type': 'application/json',
    });
    expect(init.body).toBe(describeAssistRequest(sampleContext));
    expect(init.signal).toBe(controller.signal);

    expect(outcome).toEqual({
      ok: true,
      reply: {
        kind: 'commands',
        summary: '앞판 엉덩이 옆점 X 보정 +5 mm',
        commands: [{ type: 'offset_point', pointId: 'front-hip', axis: 'x', deltaMm: 5 }],
      },
    });
  });

  it('maps fetch failures, abort, HTTP statuses, bridge error codes, and malformed replies to AssistErrorCode', async () => {
    const downClient = createBridgeAssistClient({
      url: 'http://127.0.0.1:8787',
      token: 'tok',
      fetch: vi.fn(async () => {
        throw new TypeError('Failed to fetch');
      }) as unknown as typeof fetch,
    });
    expect(await downClient.ask(sampleContext)).toMatchObject({
      ok: false,
      error: { code: 'no-bridge' },
    });

    const abortError = new DOMException('Aborted', 'AbortError');
    const timeoutClient = createBridgeAssistClient({
      url: 'http://127.0.0.1:8787',
      token: 'tok',
      fetch: vi.fn(async () => {
        throw abortError;
      }) as unknown as typeof fetch,
    });
    expect(await timeoutClient.ask(sampleContext)).toMatchObject({
      ok: false,
      error: { code: 'timeout' },
    });

    const authClient = createBridgeAssistClient({
      url: 'http://127.0.0.1:8787',
      token: 'bad',
      fetch: vi.fn(async () =>
        jsonResponse({ ok: false, error: { code: 'auth', message: '토큰 불일치' } }, 401),
      ) as unknown as typeof fetch,
    });
    expect(await authClient.ask(sampleContext)).toMatchObject({
      ok: false,
      error: { code: 'auth' },
    });

    const cliErrClient = createBridgeAssistClient({
      url: 'http://127.0.0.1:8787',
      token: 'tok',
      fetch: vi.fn(async () =>
        jsonResponse({ ok: false, error: { code: 'cli-error', message: 'CLI 실패' } }, 502),
      ) as unknown as typeof fetch,
    });
    expect(await cliErrClient.ask(sampleContext)).toMatchObject({
      ok: false,
      error: { code: 'cli-error' },
    });

    const invalidShapeClient = createBridgeAssistClient({
      url: 'http://127.0.0.1:8787',
      token: 'tok',
      fetch: vi.fn(async () =>
        jsonResponse({ ok: true, reply: { kind: 'commands', commands: [] } }),
      ) as unknown as typeof fetch,
    });
    expect(await invalidShapeClient.ask(sampleContext)).toMatchObject({
      ok: false,
      error: { code: 'invalid-reply' },
    });
  });

  it('enforces max 2 clarification turns even if the bridge returns a 3rd question', async () => {
    const client = createBridgeAssistClient({
      url: 'http://127.0.0.1:8787',
      token: 'tok',
      fetch: vi.fn(async () =>
        jsonResponse({
          ok: true,
          reply: {
            kind: 'question',
            question: '어느 점을 옮길까요?',
            options: [{ label: '앞판 엉덩이 옆점', elementId: 'front-hip' }],
          },
        }),
      ) as unknown as typeof fetch,
    });

    const res = await client.ask({
      ...sampleContext,
      clarifications: [
        { question: 'Q1', answer: 'A1' },
        { question: 'Q2', answer: 'A2' },
      ],
    });
    expect(res).toMatchObject({ ok: true, reply: { kind: 'cannot' } });
  });
});

describe('checkBridgeHealth', () => {
  it('calls GET /health with Bearer token and maps auth/no-bridge errors', async () => {
    const okFetch = vi.fn(async () => jsonResponse({ ok: true }));
    const ok = await checkBridgeHealth({
      url: 'http://127.0.0.1:8787/',
      token: 'tok',
      fetch: okFetch as unknown as typeof fetch,
    });
    expect(ok).toEqual({ ok: true });
    expect((okFetch.mock.calls[0] as unknown as [string])[0]).toBe('http://127.0.0.1:8787/health');

    const fail = await checkBridgeHealth({
      url: 'http://127.0.0.1:8787',
      token: 'bad',
      fetch: vi.fn(async () =>
        jsonResponse({ ok: false, error: { code: 'auth', message: '인증 실패' } }, 401),
      ) as unknown as typeof fetch,
    });
    expect(fail).toMatchObject({ ok: false, error: { code: 'auth' } });
  });
});
