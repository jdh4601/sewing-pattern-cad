import {
  APIConnectionError,
  AuthenticationError,
  RateLimitError,
} from '@anthropic-ai/sdk/core/error';
import type {
  BetaMessage,
  MessageCreateParamsNonStreaming,
} from '@anthropic-ai/sdk/resources/beta/messages/messages';
import { describe, expect, it, vi } from 'vitest';

import { AssistElementKind, type AssistContext } from '../core/assist/types';
import {
  createClaudeAssistClient,
  describeAssistRequest,
  type BetaMessagesTransport,
} from './assistClient';

const sampleContext: AssistContext = {
  request: '여기 5 mm 바깥으로',
  targets: [
    {
      kind: AssistElementKind.Point,
      id: 'f-hip-side',
      pieceId: 'front',
      description: '앞판 · 엉덩이 옆점 · 수식점 · 관련 치수: 엉덩이둘레(dim-hip)',
    },
  ],
  references: [
    {
      kind: AssistElementKind.Segment,
      id: 'b-seg-side',
      pieceId: 'back',
      description: '뒤판 · 외곽선 · 곡선 (허리 옆점 → 밑단 옆점)',
    },
  ],
  clarifications: [],
};

function makeFakeMessage(overrides: Partial<BetaMessage> = {}): BetaMessage {
  return {
    id: 'msg_test',
    type: 'message',
    role: 'assistant',
    model: 'claude-opus-5-5',
    content: [],
    stop_reason: 'tool_use',
    stop_sequence: null,
    stop_details: null,
    container: null,
    context_management: null,
    diagnostics: null,
    usage: {
      cache_creation: null,
      cache_creation_input_tokens: null,
      cache_read_input_tokens: null,
      fallback_credit: null,
      inference_geo: null,
      input_tokens: 100,
      iterations: null,
      output_tokens: 50,
      output_tokens_details: null,
      server_tool_use: null,
      service_tier: null,
      speed: null,
    },
    ...overrides,
  };
}

function makeTransport(
  handler: (
    params: MessageCreateParamsNonStreaming,
    options?: { signal?: AbortSignal },
  ) => Promise<BetaMessage>,
): { transport: BetaMessagesTransport; createSpy: ReturnType<typeof vi.fn> } {
  const createSpy = vi.fn(handler);
  return {
    transport: { beta: { messages: { create: createSpy } } },
    createSpy,
  };
}

describe('describeAssistRequest', () => {
  it('returns the exact JSON request payload with model, betas, fallbacks, thinking, output_config, auto tool_choice, and strict tools', () => {
    const raw = describeAssistRequest(sampleContext);
    const body = JSON.parse(raw) as MessageCreateParamsNonStreaming;

    expect(body.model).toBe('claude-opus-5-5');
    expect(body.betas).toEqual(['server-side-fallback-2026-07-01']);
    expect(body.fallbacks).toBe('default');
    expect(body.output_config).toEqual({ effort: 'low' });
    expect(body.thinking).toEqual({ type: 'adaptive' });
    expect(body.tool_choice).toEqual({ type: 'auto' });

    const tools = body.tools ?? [];
    const names = tools.map(t => ('name' in t ? t.name : ''));
    expect(names).toEqual(
      expect.arrayContaining([
        'offset_point',
        'reset_offset',
        'move_free_point',
        'set_dimension',
        'lock_axis',
        'match_segment_length',
        'ask_clarification',
        'cannot_do',
      ]),
    );
    for (const tool of tools) {
      expect('strict' in tool && tool.strict).toBe(true);
    }
    expect(raw).toContain('여기 5 mm 바깥으로');
    expect(raw).not.toContain('sk-ant');
  });
});

describe('createClaudeAssistClient', () => {
  it('returns no-key immediately without calling transport when apiKey is empty', async () => {
    const { transport, createSpy } = makeTransport(async () => makeFakeMessage());
    const client = createClaudeAssistClient({ apiKey: '   ', client: transport });

    const outcome = await client.ask(sampleContext);
    expect(outcome).toMatchObject({ ok: false, error: { code: 'no-key' } });
    expect(createSpy).not.toHaveBeenCalled();
  });

  it('parses command tool_use blocks and forwards AbortSignal', async () => {
    const { transport, createSpy } = makeTransport(async () =>
      makeFakeMessage({
        content: [
          { type: 'text', text: '앞판 엉덩이 옆점을 X축으로 +5 mm 보정합니다.', citations: null },
          {
            type: 'tool_use',
            id: 'tu_1',
            name: 'offset_point',
            input: { pointId: 'f-hip-side', axis: 'x', deltaMm: 5 },
          },
        ],
      }),
    );

    const controller = new AbortController();
    const client = createClaudeAssistClient({ apiKey: 'test-key', client: transport });
    const outcome = await client.ask(sampleContext, controller.signal);

    expect(createSpy).toHaveBeenCalledTimes(1);
    const [params, reqOpts] = createSpy.mock.calls[0] as [
      MessageCreateParamsNonStreaming,
      { signal?: AbortSignal },
    ];
    expect(params.model).toBe('claude-opus-5-5');
    expect(params.betas).toEqual(['server-side-fallback-2026-07-01']);
    expect(params.fallbacks).toBe('default');
    expect(params.thinking).toEqual({ type: 'adaptive' });
    expect(params.output_config).toEqual({ effort: 'low' });
    expect(params.tool_choice).toEqual({ type: 'auto' });
    expect(reqOpts.signal).toBe(controller.signal);

    expect(outcome).toEqual({
      ok: true,
      reply: {
        kind: 'commands',
        commands: [{ type: 'offset_point', pointId: 'f-hip-side', axis: 'x', deltaMm: 5 }],
        summary: '앞판 엉덩이 옆점을 X축으로 +5 mm 보정합니다.',
      },
    });
  });

  it('parses ask_clarification and enforces max 2 clarification turns (PRD R14)', async () => {
    const { transport } = makeTransport(async () =>
      makeFakeMessage({
        content: [
          {
            type: 'tool_use',
            id: 'tu_q',
            name: 'ask_clarification',
            input: {
              question: '어느 점을 옮길까요?',
              options: [
                { label: '앞판 엉덩이 옆점', elementId: 'f-hip-side' },
                { label: '앞판 허리 옆점', elementId: 'f-waist-side' },
              ],
            },
          },
        ],
      }),
    );

    const client = createClaudeAssistClient({ apiKey: 'test-key', client: transport });

    const first = await client.ask(sampleContext);
    expect(first).toEqual({
      ok: true,
      reply: {
        kind: 'question',
        question: '어느 점을 옮길까요?',
        options: [
          { label: '앞판 엉덩이 옆점', elementId: 'f-hip-side' },
          { label: '앞판 허리 옆점', elementId: 'f-waist-side' },
        ],
      },
    });

    const afterTwo = await client.ask({
      ...sampleContext,
      clarifications: [
        { question: 'Q1', answer: 'A1' },
        { question: 'Q2', answer: 'A2' },
      ],
    });
    expect(afterTwo).toMatchObject({ ok: true, reply: { kind: 'cannot' } });
  });

  it('parses cannot_do tool_use into a cannot reply', async () => {
    const { transport } = makeTransport(async () =>
      makeFakeMessage({
        content: [
          {
            type: 'tool_use',
            id: 'tu_no',
            name: 'cannot_do',
            input: { reason: '잠긴 축은 이동할 수 없습니다.' },
          },
        ],
      }),
    );

    const client = createClaudeAssistClient({ apiKey: 'test-key', client: transport });
    const outcome = await client.ask(sampleContext);
    expect(outcome).toEqual({
      ok: true,
      reply: { kind: 'cannot', reason: '잠긴 축은 이동할 수 없습니다.' },
    });
  });

  it('maps stop_reason refusal to AssistErrorCode refusal', async () => {
    const { transport } = makeTransport(async () =>
      makeFakeMessage({ stop_reason: 'refusal', content: [] }),
    );
    const client = createClaudeAssistClient({ apiKey: 'test-key', client: transport });

    const outcome = await client.ask(sampleContext);
    expect(outcome).toMatchObject({ ok: false, error: { code: 'refusal' } });
  });

  it('maps SDK auth, rate-limit, network, and invalid-reply errors accurately', async () => {
    const authClient = createClaudeAssistClient({
      apiKey: 'bad',
      client: makeTransport(async () => {
        throw new AuthenticationError(401, { error: { message: 'invalid key' } }, 'invalid key', new Headers());
      }).transport,
    });
    expect(await authClient.ask(sampleContext)).toMatchObject({ ok: false, error: { code: 'auth' } });

    const rateClient = createClaudeAssistClient({
      apiKey: 'k',
      client: makeTransport(async () => {
        throw new RateLimitError(429, { error: { message: 'slow down' } }, 'slow down', new Headers());
      }).transport,
    });
    expect(await rateClient.ask(sampleContext)).toMatchObject({ ok: false, error: { code: 'rate-limit' } });

    const netClient = createClaudeAssistClient({
      apiKey: 'k',
      client: makeTransport(async () => {
        throw new APIConnectionError({ message: 'offline' });
      }).transport,
    });
    expect(await netClient.ask(sampleContext)).toMatchObject({ ok: false, error: { code: 'network' } });

    const invalidClient = createClaudeAssistClient({
      apiKey: 'k',
      client: makeTransport(async () =>
        makeFakeMessage({
          stop_reason: 'end_turn',
          content: [{ type: 'text', text: '도구 없이 텍스트만 반환', citations: null }],
        }),
      ).transport,
    });
    expect(await invalidClient.ask(sampleContext)).toMatchObject({
      ok: false,
      error: { code: 'invalid-reply' },
    });
  });

  it('parses all remaining command tools and rejects malformed tool inputs', async () => {
    const { transport } = makeTransport(async () =>
      makeFakeMessage({
        content: [
          { type: 'tool_use', id: 't1', name: 'reset_offset', input: { pointId: 'f-hip-side', axis: 'x' } },
          { type: 'tool_use', id: 't2', name: 'move_free_point', input: { pointId: 'p1', dxMm: 3, dyMm: -2 } },
          { type: 'tool_use', id: 't3', name: 'set_dimension', input: { dimensionId: 'dim-hip', valueMm: 1000 } },
          { type: 'tool_use', id: 't4', name: 'lock_axis', input: { pointId: 'f-hip-side', axis: 'y', locked: true } },
          {
            type: 'tool_use',
            id: 't5',
            name: 'match_segment_length',
            input: { segmentId: 'f-seg-side', referenceSegmentId: 'b-seg-side', pointId: 'f-hip-side', axis: 'x' },
          },
        ],
      }),
    );

    const client = createClaudeAssistClient({ apiKey: 'k', client: transport });
    const res = await client.ask(sampleContext);
    expect(res.ok).toBe(true);
    if (res.ok && res.reply.kind === 'commands') {
      expect(res.reply.commands).toHaveLength(5);
      expect(res.reply.summary).toBe('5개의 수정 명령 적용');
    }

    const badToolClient = createClaudeAssistClient({
      apiKey: 'k',
      client: makeTransport(async () =>
        makeFakeMessage({
          content: [
            { type: 'tool_use', id: 't_bad', name: 'offset_point', input: { pointId: 'f-hip-side', axis: 'z', deltaMm: 5 } },
          ],
        }),
      ).transport,
    });
    expect(await badToolClient.ask(sampleContext)).toMatchObject({
      ok: false,
      error: { code: 'invalid-reply' },
    });
  });
});
