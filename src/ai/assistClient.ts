import type { AssistCommand, AssistContext, AssistReply } from '../core/assist/types';

export const DEFAULT_BRIDGE_URL = 'http://127.0.0.1:8787' as const;
const MAX_CLARIFICATIONS = 2;

export type BridgeAssistErrorCode =
  | 'no-bridge'
  | 'auth'
  | 'timeout'
  | 'cli-error'
  | 'invalid-reply';

export type AssistErrorCode =
  | BridgeAssistErrorCode
  /** @deprecated Legacy v0.2 codes kept only until QA task 35 updates clarification-eval.test.ts. */
  | 'no-key'
  | 'rate-limit'
  | 'network'
  | 'refusal';

export interface AssistError {
  code: AssistErrorCode;
  /** Korean, shown in the bubble. */
  message: string;
}

export type AssistOutcome = { ok: true; reply: AssistReply } | { ok: false; error: AssistError };

/** Injectable so UI tests and QA use a fake; the real one talks to the local CLI bridge (task 33). */
export interface AssistClient {
  ask(context: AssistContext, signal?: AbortSignal): Promise<AssistOutcome>;
}

export interface BridgeAssistOptions {
  /** Base URL of the local bridge, e.g. http://127.0.0.1:8787 */
  url: string;
  /** One-time Bearer token printed by `npm run assist-bridge`. */
  token: string;
  /** Injectable fetch for deterministic tests without network calls. */
  fetch?: typeof globalThis.fetch;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isNonEmptyString(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0;
}

function isAxis(value: unknown): value is 'x' | 'y' {
  return value === 'x' || value === 'y';
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

function parseCommand(raw: unknown): AssistCommand | null {
  if (!isRecord(raw) || typeof raw.type !== 'string') return null;

  switch (raw.type) {
    case 'offset_point':
      return isNonEmptyString(raw.pointId) && isAxis(raw.axis) && isFiniteNumber(raw.deltaMm)
        ? { type: 'offset_point', pointId: raw.pointId, axis: raw.axis, deltaMm: raw.deltaMm }
        : null;
    case 'reset_offset':
      return isNonEmptyString(raw.pointId) && isAxis(raw.axis)
        ? { type: 'reset_offset', pointId: raw.pointId, axis: raw.axis }
        : null;
    case 'move_free_point':
      return isNonEmptyString(raw.pointId) && isFiniteNumber(raw.dxMm) && isFiniteNumber(raw.dyMm)
        ? { type: 'move_free_point', pointId: raw.pointId, dxMm: raw.dxMm, dyMm: raw.dyMm }
        : null;
    case 'set_dimension':
      return isNonEmptyString(raw.dimensionId) && isFiniteNumber(raw.valueMm)
        ? { type: 'set_dimension', dimensionId: raw.dimensionId, valueMm: raw.valueMm }
        : null;
    case 'lock_axis':
      return isNonEmptyString(raw.pointId) && isAxis(raw.axis) && typeof raw.locked === 'boolean'
        ? { type: 'lock_axis', pointId: raw.pointId, axis: raw.axis, locked: raw.locked }
        : null;
    case 'match_segment_length':
      return isNonEmptyString(raw.segmentId) &&
        isNonEmptyString(raw.referenceSegmentId) &&
        isNonEmptyString(raw.pointId) &&
        isAxis(raw.axis)
        ? {
            type: 'match_segment_length',
            segmentId: raw.segmentId,
            referenceSegmentId: raw.referenceSegmentId,
            pointId: raw.pointId,
            axis: raw.axis,
          }
        : null;
    default:
      return null;
  }
}

function parseReply(raw: unknown, clarificationCount: number): AssistReply | null {
  if (!isRecord(raw) || typeof raw.kind !== 'string') return null;

  if (raw.kind === 'cannot') {
    return isNonEmptyString(raw.reason) ? { kind: 'cannot', reason: raw.reason.trim() } : null;
  }

  if (raw.kind === 'question') {
    if (!isNonEmptyString(raw.question) || !Array.isArray(raw.options)) return null;
    const options: { label: string; elementId?: string }[] = [];
    for (const item of raw.options) {
      if (!isRecord(item) || !isNonEmptyString(item.label)) return null;
      if (item.elementId !== undefined && item.elementId !== null && typeof item.elementId !== 'string') {
        return null;
      }
      const elementId = isNonEmptyString(item.elementId) ? item.elementId.trim() : undefined;
      options.push(elementId ? { label: item.label.trim(), elementId } : { label: item.label.trim() });
    }
    if (options.length === 0) return null;
    if (clarificationCount >= MAX_CLARIFICATIONS) {
      return {
        kind: 'cannot',
        reason: '질문 횟수(최대 2회)를 초과했습니다. 도면에서 수정할 점이나 선을 직접 선택해 주세요.',
      };
    }
    return { kind: 'question', question: raw.question.trim(), options };
  }

  if (raw.kind === 'commands') {
    if (!Array.isArray(raw.commands) || raw.commands.length === 0 || !isNonEmptyString(raw.summary)) {
      return null;
    }
    const commands: AssistCommand[] = [];
    for (const item of raw.commands) {
      const cmd = parseCommand(item);
      if (!cmd) return null;
      commands.push(cmd);
    }
    return { kind: 'commands', commands, summary: raw.summary.trim() };
  }

  return null;
}

function mapBridgeError(status: number, body: unknown): AssistError {
  if (isRecord(body) && isRecord(body.error) && typeof body.error.code === 'string') {
    const msg = isNonEmptyString(body.error.message)
      ? body.error.message.trim()
      : '브리지 요청 처리에 실패했습니다.';
    switch (body.error.code) {
      case 'auth':
        return { code: 'auth', message: msg };
      case 'timeout':
        return { code: 'timeout', message: msg };
      case 'cli-error':
        return { code: 'cli-error', message: msg };
      case 'invalid-reply':
      case 'bad-request':
        return { code: 'invalid-reply', message: msg };
    }
  }
  if (status === 401 || status === 403) {
    return { code: 'auth', message: '브리지 토큰이 올바르지 않거나 허용되지 않은 출처입니다.' };
  }
  if (status === 504) {
    return { code: 'timeout', message: '응답 시간이 초과되었습니다.' };
  }
  if (status >= 500) {
    return { code: 'cli-error', message: '로컬 브리지에서 Claude CLI 실행에 실패했습니다.' };
  }
  return { code: 'invalid-reply', message: '브리지 응답을 해석할 수 없습니다.' };
}

function errorName(error: unknown): string | undefined {
  if (typeof error !== 'object' || error === null || !('name' in error)) return undefined;
  const name = (error as { name: unknown }).name;
  return typeof name === 'string' ? name : undefined;
}

function mapFetchException(error: unknown, signal?: AbortSignal): AssistError {
  const name = errorName(error);
  if (signal?.aborted || name === 'AbortError' || name === 'TimeoutError') {
    return { code: 'timeout', message: '요청 시간이 초과되었거나 취소되었습니다.' };
  }
  return {
    code: 'no-bridge',
    message: '로컬 브리지에 연결할 수 없습니다. npm run assist-bridge 실행 상태를 확인하세요.',
  };
}

function normalizeOptions(options: BridgeAssistOptions) {
  return {
    baseUrl: options.url.trim().replace(/\/+$/, ''),
    token: options.token.trim(),
    fetchFn: options.fetch ?? globalThis.fetch,
  };
}

/** Task 33: browser client talking to the local Claude Code CLI bridge over fetch. */
export function createBridgeAssistClient(options: BridgeAssistOptions): AssistClient {
  const { baseUrl, token, fetchFn } = normalizeOptions(options);

  return {
    async ask(context: AssistContext, signal?: AbortSignal): Promise<AssistOutcome> {
      if (!baseUrl || !token) {
        return {
          ok: false,
          error: { code: 'no-bridge', message: '로컬 브리지 주소와 토큰을 설정해 주세요.' },
        };
      }

      let response: Response;
      try {
        response = await fetchFn(`${baseUrl}/assist`, {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${token}`,
            'Content-Type': 'application/json',
          },
          body: describeAssistRequest(context),
          signal,
        });
      } catch (error) {
        return { ok: false, error: mapFetchException(error, signal) };
      }

      let payload: unknown;
      try {
        payload = await response.json();
      } catch {
        return { ok: false, error: mapBridgeError(response.status, null) };
      }

      if (!response.ok || !isRecord(payload) || payload.ok !== true) {
        return { ok: false, error: mapBridgeError(response.status, payload) };
      }

      const reply = parseReply(payload.reply, context.clarifications.length);
      if (!reply) {
        return {
          ok: false,
          error: { code: 'invalid-reply', message: '브리지 응답 형식이 올바르지 않습니다.' },
        };
      }
      return { ok: true, reply };
    },
  };
}

/** Checks GET /health on the local bridge with the configured Bearer token. */
export async function checkBridgeHealth(
  options: BridgeAssistOptions,
  signal?: AbortSignal,
): Promise<{ ok: true } | { ok: false; error: AssistError }> {
  const { baseUrl, token, fetchFn } = normalizeOptions(options);
  if (!baseUrl || !token) {
    return {
      ok: false,
      error: { code: 'no-bridge', message: '로컬 브리지 주소와 토큰을 설정해 주세요.' },
    };
  }

  let response: Response;
  try {
    response = await fetchFn(`${baseUrl}/health`, {
      method: 'GET',
      headers: { Authorization: `Bearer ${token}` },
      signal,
    });
  } catch (error) {
    return { ok: false, error: mapFetchException(error, signal) };
  }

  let payload: unknown = null;
  try {
    payload = await response.json();
  } catch {
    // Handled below via status code.
  }

  if (response.ok && isRecord(payload) && payload.ok === true) {
    return { ok: true };
  }
  return { ok: false, error: mapBridgeError(response.status, payload) };
}

/** Request body exactly as sent to POST /assist on the local bridge ("전송 내용 보기", PRD R17). */
export function describeAssistRequest(context: AssistContext): string {
  return JSON.stringify({ context }, null, 2);
}

/**
 * @deprecated Legacy v0.2 shim kept only until UI task 34 migrates coreAdapter.ts
 * to createBridgeAssistClient. Contains no SDK dependency.
 */
export function createClaudeAssistClient(options: { apiKey: string; model?: string }): AssistClient {
  void options;
  return createBridgeAssistClient({ url: '', token: '' });
}
