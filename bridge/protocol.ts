// Standalone protocol types matching the shape of src/core/assist/types.ts
// so bridge/ stays self-contained under tsconfig.bridge.json (NodeNext).

export interface AssistElement {
  kind: 'point' | 'segment';
  id: string;
  pieceId: string;
  description: string;
}

export interface AssistContext {
  request: string;
  targets: AssistElement[];
  references: AssistElement[];
  clarifications: { question: string; answer: string }[];
}

export type AssistCommand =
  | { type: 'offset_point'; pointId: string; axis: 'x' | 'y'; deltaMm: number }
  | { type: 'reset_offset'; pointId: string; axis: 'x' | 'y' }
  | { type: 'move_free_point'; pointId: string; dxMm: number; dyMm: number }
  | { type: 'set_dimension'; dimensionId: string; valueMm: number }
  | { type: 'lock_axis'; pointId: string; axis: 'x' | 'y'; locked: boolean }
  | { type: 'match_segment_length'; segmentId: string; referenceSegmentId: string; pointId: string; axis: 'x' | 'y' };

export type AssistReply =
  | { kind: 'commands'; commands: AssistCommand[]; summary: string }
  | { kind: 'question'; question: string; options: { label: string; elementId?: string }[] }
  | { kind: 'cannot'; reason: string };

export type BridgeErrorCode = 'auth' | 'bad-request' | 'timeout' | 'cli-error' | 'invalid-reply';

export interface BridgeErrorResponse {
  ok: false;
  error: {
    code: BridgeErrorCode;
    message: string;
  };
}

export interface BridgeSuccessResponse {
  ok: true;
  reply: AssistReply;
}

export const MAX_CLARIFICATIONS = 2;

export const ASSIST_REPLY_JSON_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  properties: {
    kind: { enum: ['commands', 'question', 'cannot'] },
    summary: { type: ['string', 'null'] },
    commands: {
      type: ['array', 'null'],
      items: {
        anyOf: [
          {
            type: 'object',
            additionalProperties: false,
            properties: {
              type: { const: 'offset_point' },
              pointId: { type: 'string' },
              axis: { enum: ['x', 'y'] },
              deltaMm: { type: 'number' },
            },
            required: ['type', 'pointId', 'axis', 'deltaMm'],
          },
          {
            type: 'object',
            additionalProperties: false,
            properties: {
              type: { const: 'reset_offset' },
              pointId: { type: 'string' },
              axis: { enum: ['x', 'y'] },
            },
            required: ['type', 'pointId', 'axis'],
          },
          {
            type: 'object',
            additionalProperties: false,
            properties: {
              type: { const: 'move_free_point' },
              pointId: { type: 'string' },
              dxMm: { type: 'number' },
              dyMm: { type: 'number' },
            },
            required: ['type', 'pointId', 'dxMm', 'dyMm'],
          },
          {
            type: 'object',
            additionalProperties: false,
            properties: {
              type: { const: 'set_dimension' },
              dimensionId: { type: 'string' },
              valueMm: { type: 'number' },
            },
            required: ['type', 'dimensionId', 'valueMm'],
          },
          {
            type: 'object',
            additionalProperties: false,
            properties: {
              type: { const: 'lock_axis' },
              pointId: { type: 'string' },
              axis: { enum: ['x', 'y'] },
              locked: { type: 'boolean' },
            },
            required: ['type', 'pointId', 'axis', 'locked'],
          },
          {
            type: 'object',
            additionalProperties: false,
            properties: {
              type: { const: 'match_segment_length' },
              segmentId: { type: 'string' },
              referenceSegmentId: { type: 'string' },
              pointId: { type: 'string' },
              axis: { enum: ['x', 'y'] },
            },
            required: ['type', 'segmentId', 'referenceSegmentId', 'pointId', 'axis'],
          },
        ],
      },
    },
    question: { type: ['string', 'null'] },
    options: {
      type: ['array', 'null'],
      items: {
        type: 'object',
        additionalProperties: false,
        properties: {
          label: { type: 'string' },
          elementId: { type: ['string', 'null'] },
        },
        required: ['label', 'elementId'],
      },
    },
    reason: { type: ['string', 'null'] },
  },
  required: ['kind'],
} as const;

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

function isAssistElement(value: unknown): value is AssistElement {
  return (
    isRecord(value) &&
    (value.kind === 'point' || value.kind === 'segment') &&
    typeof value.id === 'string' &&
    typeof value.pieceId === 'string' &&
    typeof value.description === 'string'
  );
}

/** Validates incoming POST /assist `{ context }` payload. */
export function parseAssistRequestBody(body: unknown): AssistContext | null {
  if (!isRecord(body) || !isRecord(body.context)) return null;
  const ctx = body.context;
  if (typeof ctx.request !== 'string') return null;
  if (!Array.isArray(ctx.targets) || !ctx.targets.every(isAssistElement)) return null;
  if (!Array.isArray(ctx.references) || !ctx.references.every(isAssistElement)) return null;
  if (!Array.isArray(ctx.clarifications)) return null;

  const clarifications: { question: string; answer: string }[] = [];
  for (const item of ctx.clarifications) {
    if (!isRecord(item) || typeof item.question !== 'string' || typeof item.answer !== 'string') {
      return null;
    }
    clarifications.push({ question: item.question, answer: item.answer });
  }

  return {
    request: ctx.request,
    targets: ctx.targets,
    references: ctx.references,
    clarifications,
  };
}

function formatElementList(items: readonly AssistElement[]): string {
  if (items.length === 0) return '(없음)';
  return items.map(el => `- [${el.kind}] id=${el.id} (조각=${el.pieceId}): ${el.description}`).join('\n');
}

/** Formats the AssistContext into a single stdin prompt for `claude -p`. */
export function buildCliPrompt(context: AssistContext): string {
  const lines = [
    '당신은 의류 패턴 CAD 편집기의 수정 명령 선택 도우미입니다.',
    '좌표를 직접 계산하지 말고 JSON 스키마에 맞춰 kind가 commands, question, cannot 중 하나인 객체만 반환하세요.',
    '규칙:',
    '1. 수정 대상(targets)에 포함된 요소만 변경할 수 있습니다. 참조 요소(references)는 읽기 전용 참조(예: referenceSegmentId)로만 사용하세요.',
    '2. X축은 오른쪽이 양수(+), Y축은 아래쪽이 양수(+)입니다. 단위는 mm입니다. 바깥/안쪽 방향은 각 점의 "바깥 = X+" 또는 "바깥 = X-" 표기를 따르세요.',
    '3. 대상 점이나 이동량 등 요청이 애매하면 kind="question"으로 짧은 한국어 질문과 선택지(options)를 반환하세요.',
    '4. 잠긴 축 이동, 선에 연결된 점 삭제, 영역 밖 요소 수정 등 불가능한 요청은 kind="cannot"으로 한국어 사유(reason)를 반환하세요.',
    '5. kind="commands"일 때 summary에 간단한 한국어 한 줄 요약을 넣으세요.',
    '',
    `사용자 요청: ${context.request}`,
    '',
    '수정 대상(동그라미 안, 변경 가능):',
    formatElementList(context.targets),
    '',
    '참조 요소(동그라미 밖, 참조 전용):',
    formatElementList(context.references),
  ];

  if (context.clarifications.length > 0) {
    lines.push('', '이전 되묻기와 사용자 답변:');
    for (const turn of context.clarifications) {
      lines.push(`Q: ${turn.question}`, `A: ${turn.answer}`);
    }
  }

  if (context.clarifications.length >= MAX_CLARIFICATIONS) {
    lines.push(
      '',
      '(안내: 질문 횟수 한도에 도달했습니다. kind="question" 대신 kind="commands" 또는 kind="cannot"을 선택하세요.)',
    );
  }

  return lines.join('\n');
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

function fallbackSummary(commands: readonly AssistCommand[]): string {
  if (commands.length === 1) {
    const cmd = commands[0]!;
    switch (cmd.type) {
      case 'offset_point':
        return `${cmd.axis.toUpperCase()} 보정 ${cmd.deltaMm >= 0 ? '+' : ''}${cmd.deltaMm} mm`;
      case 'reset_offset':
        return `${cmd.axis.toUpperCase()} 보정 초기화`;
      case 'move_free_point':
        return `자유점 이동 (${cmd.dxMm}, ${cmd.dyMm} mm)`;
      case 'set_dimension':
        return `치수 ${cmd.valueMm} mm로 변경`;
      case 'lock_axis':
        return `${cmd.axis.toUpperCase()} 축 ${cmd.locked ? '잠금' : '잠금 해제'}`;
      case 'match_segment_length':
        return '기준 선 길이에 맞춰 조정';
    }
  }
  return `${commands.length}개의 수정 명령 적용`;
}

/** Validates an untrusted object into a strict AssistReply (commands | question | cannot). */
export function validateAssistReply(raw: unknown, clarificationCount: number): AssistReply | null {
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
    if (!Array.isArray(raw.commands) || raw.commands.length === 0) return null;
    const commands: AssistCommand[] = [];
    for (const item of raw.commands) {
      const cmd = parseCommand(item);
      if (!cmd) return null;
      commands.push(cmd);
    }
    const summary = isNonEmptyString(raw.summary) ? raw.summary.trim() : fallbackSummary(commands);
    return { kind: 'commands', commands, summary };
  }

  return null;
}

function tryParseJsonString(text: string): unknown {
  const trimmed = text.trim();
  const fenced = /^```(?:json)?\s*([\s\S]*?)\s*```$/i.exec(trimmed);
  const candidate = fenced?.[1] ?? trimmed;
  try {
    return JSON.parse(candidate);
  } catch {
    return null;
  }
}

/** Parses `claude -p --output-format json` stdout into a validated AssistReply or error code. */
export function parseCliStdout(
  stdout: string,
  clarificationCount: number,
): { ok: true; reply: AssistReply } | { ok: false; code: 'cli-error' | 'invalid-reply'; message: string } {
  let envelope: unknown;
  try {
    envelope = JSON.parse(stdout);
  } catch {
    return { ok: false, code: 'invalid-reply', message: 'CLI 응답 JSON을 해석할 수 없습니다.' };
  }
  if (!isRecord(envelope)) {
    return { ok: false, code: 'invalid-reply', message: 'CLI 응답 형식이 올바르지 않습니다.' };
  }
  if (envelope.is_error === true) {
    const detail = isNonEmptyString(envelope.result) ? envelope.result.trim() : 'Claude CLI 실행 중 오류가 발생했습니다.';
    return { ok: false, code: 'cli-error', message: detail };
  }

  let candidate: unknown = envelope.structured_output;
  if (candidate === undefined || candidate === null) {
    if (typeof envelope.result === 'string') {
      candidate = tryParseJsonString(envelope.result);
    } else if (isRecord(envelope.result)) {
      candidate = envelope.result;
    }
  }

  const reply = validateAssistReply(candidate, clarificationCount);
  if (!reply) {
    return { ok: false, code: 'invalid-reply', message: '모델 응답이 예상된 형식과 일치하지 않습니다.' };
  }
  return { ok: true, reply };
}
