import {
  APIConnectionError,
  APIConnectionTimeoutError,
  APIError,
  APIUserAbortError,
  AuthenticationError,
  CredentialsError,
  GatewayTimeoutError,
  InternalServerError,
  OverloadedError,
  PermissionDeniedError,
  RateLimitError,
  RequestTimeoutError,
  ServiceUnavailableError,
} from '@anthropic-ai/sdk/core/error';
import type {
  BetaMessage,
  BetaMessageParam,
  MessageCreateParamsNonStreaming,
} from '@anthropic-ai/sdk/resources/beta/messages/messages';

import type { AssistContext, AssistReply } from '../core/assist/types';
import { ASSIST_TOOLS, MAX_CLARIFICATIONS, parseAssistMessage } from './tools';

export const DEFAULT_ASSIST_MODEL = 'claude-opus-5-5' as const;
export const SERVER_SIDE_FALLBACK_BETA = 'server-side-fallback-2026-07-01' as const;
const DEFAULT_MAX_TOKENS = 2048;

export type AssistErrorCode = 'no-key' | 'auth' | 'rate-limit' | 'network' | 'refusal' | 'invalid-reply';

export interface AssistError {
  code: AssistErrorCode;
  /** Korean, shown in the bubble. */
  message: string;
}

export type AssistOutcome = { ok: true; reply: AssistReply } | { ok: false; error: AssistError };

/** Injectable so UI tests and QA use a fake; the real one wraps @anthropic-ai/sdk (task 27). */
export interface AssistClient {
  ask(context: AssistContext, signal?: AbortSignal): Promise<AssistOutcome>;
}

/** Minimal subset of the Anthropic SDK client used by createClaudeAssistClient. */
export interface BetaMessagesTransport {
  beta: {
    messages: {
      create(
        params: MessageCreateParamsNonStreaming,
        options?: { signal?: AbortSignal },
      ): Promise<BetaMessage>;
    };
  };
}

export interface ClaudeAssistOptions {
  apiKey: string;
  /** Defaults to 'claude-opus-5-5' (PRD §7.3). */
  model?: string;
  /** Optional SDK transport for deterministic tests without network calls. */
  client?: BetaMessagesTransport;
}

const ASSIST_SYSTEM_PROMPT = [
  '당신은 의류 패턴 CAD 편집기의 수정 명령 선택 도우미입니다.',
  '좌표를 직접 계산하지 말고 제공된 도구만 호출하세요.',
  '규칙:',
  '1. 수정 대상(targets)에 포함된 요소만 변경할 수 있습니다. 참조 요소(references)는 읽기 전용 참조(예: referenceSegmentId)로만 사용하세요.',
  '2. X축은 오른쪽이 양수(+), Y축은 아래쪽이 양수(+)입니다. 단위는 mm입니다.',
  '3. 대상 점이나 이동량 등 요청이 애매하면 ask_clarification 도구로 짧게 한국어로 되묻고 선택지를 제시하세요.',
  '4. 잠긴 축 이동, 선에 연결된 점 삭제, 영역 밖 요소 수정 등 불가능한 요청은 cannot_do 도구로 이유를 한국어로 안내하세요.',
  '5. 수정 도구를 호출할 때 간단한 한국어 요약을 한 줄 텍스트로 함께 남길 수 있습니다.',
].join('\n');

function formatElementList(items: AssistContext['targets']): string {
  if (items.length === 0) return '(없음)';
  return items.map(el => `- [${el.kind}] id=${el.id} (조각=${el.pieceId}): ${el.description}`).join('\n');
}

function buildMessages(context: AssistContext): BetaMessageParam[] {
  const initialLines = [
    `사용자 요청: ${context.request}`,
    '',
    '수정 대상(동그라미 안, 변경 가능):',
    formatElementList(context.targets),
    '',
    '참조 요소(동그라미 밖, 참조 전용):',
    formatElementList(context.references),
  ];

  const messages: BetaMessageParam[] = [{ role: 'user', content: initialLines.join('\n') }];

  for (const turn of context.clarifications) {
    messages.push({ role: 'assistant', content: turn.question });
    messages.push({ role: 'user', content: turn.answer });
  }

  if (context.clarifications.length >= MAX_CLARIFICATIONS) {
    const last = messages.at(-1)!;
    last.content = `${String(last.content)}\n\n(안내: 추가 질문 횟수 한도에 도달했습니다. ask_clarification 대신 수정 도구를 고르거나 cannot_do를 호출하세요.)`;
  }

  return messages;
}

/** Builds the exact non-streaming Beta Messages request payload sent to Claude. */
export function buildAssistRequestParams(
  context: AssistContext,
  model: string = DEFAULT_ASSIST_MODEL,
): MessageCreateParamsNonStreaming {
  return {
    model,
    max_tokens: DEFAULT_MAX_TOKENS,
    betas: [SERVER_SIDE_FALLBACK_BETA],
    fallbacks: 'default',
    thinking: { type: 'adaptive' },
    output_config: { effort: 'low' },
    tool_choice: { type: 'auto' },
    system: ASSIST_SYSTEM_PROMPT,
    tools: ASSIST_TOOLS,
    messages: buildMessages(context),
  };
}

function mapSdkError(error: unknown): AssistError {
  if (
    error instanceof AuthenticationError ||
    error instanceof PermissionDeniedError ||
    error instanceof CredentialsError
  ) {
    return { code: 'auth', message: 'API 키가 올바르지 않거나 권한이 없습니다.' };
  }
  if (error instanceof RateLimitError) {
    return { code: 'rate-limit', message: '요청이 너무 많습니다. 잠시 후 다시 시도해 주세요.' };
  }
  if (
    error instanceof APIConnectionError ||
    error instanceof APIConnectionTimeoutError ||
    error instanceof APIUserAbortError ||
    error instanceof RequestTimeoutError ||
    error instanceof OverloadedError ||
    error instanceof ServiceUnavailableError ||
    error instanceof GatewayTimeoutError ||
    error instanceof InternalServerError
  ) {
    return { code: 'network', message: '네트워크 연결 또는 서버 응답에 실패했습니다.' };
  }
  if (error instanceof APIError) {
    if (error.status === 401 || error.status === 403) {
      return { code: 'auth', message: 'API 키가 올바르지 않거나 권한이 없습니다.' };
    }
    if (error.status === 429) {
      return { code: 'rate-limit', message: '요청이 너무 많습니다. 잠시 후 다시 시도해 주세요.' };
    }
    if (error.status !== undefined && error.status >= 500) {
      return { code: 'network', message: '서버 응답 오류가 발생했습니다. 잠시 후 다시 시도해 주세요.' };
    }
    return { code: 'invalid-reply', message: '요청을 처리하지 못했습니다. 다시 시도해 주세요.' };
  }
  return { code: 'network', message: '네트워크 오류가 발생했습니다. 연결을 확인해 주세요.' };
}

/** Task 27: real client. Browser-only, the user's own key, no server. */
export function createClaudeAssistClient(options: ClaudeAssistOptions): AssistClient {
  const apiKey = options.apiKey.trim();
  const model = options.model ?? DEFAULT_ASSIST_MODEL;
  let cachedTransport: BetaMessagesTransport | undefined = options.client;

  async function resolveTransport(): Promise<BetaMessagesTransport> {
    if (cachedTransport) return cachedTransport;
    const { default: Anthropic } = await import('@anthropic-ai/sdk');
    const sdk: BetaMessagesTransport = new Anthropic({
      apiKey,
      dangerouslyAllowBrowser: true,
    });
    cachedTransport = sdk;
    return sdk;
  }

  return {
    async ask(context: AssistContext, signal?: AbortSignal): Promise<AssistOutcome> {
      if (!apiKey) {
        return {
          ok: false,
          error: { code: 'no-key', message: 'Claude API 키가 설정되지 않았습니다.' },
        };
      }

      try {
        const transport = await resolveTransport();
        const params = buildAssistRequestParams(context, model);
        const message = await transport.beta.messages.create(
          params,
          signal ? { signal } : undefined,
        );
        return parseAssistMessage(message, context.clarifications.length);
      } catch (error) {
        return { ok: false, error: mapSdkError(error) };
      }
    },
  };
}

/** Task 27: request body exactly as it would be sent, for "전송 내용 보기" (PRD R17). */
export function describeAssistRequest(context: AssistContext): string {
  return JSON.stringify(buildAssistRequestParams(context), null, 2);
}
