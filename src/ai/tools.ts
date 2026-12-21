import type {
  BetaMessage,
  BetaTool,
  BetaToolUseBlock,
} from '@anthropic-ai/sdk/resources/beta/messages/messages';

import type { AssistCommand, AssistReply } from '../core/assist/types';
import type { AssistOutcome } from './assistClient';

export const MAX_CLARIFICATIONS = 2;

export const ASSIST_TOOLS: BetaTool[] = [
  {
    name: 'offset_point',
    description: '수식점의 X 또는 Y 축 보정값(offset)을 지정한 mm만큼 더하거나 뺍니다. 동그라미 안(targets)의 점만 변경할 수 있습니다.',
    strict: true,
    input_schema: {
      type: 'object',
      additionalProperties: false,
      properties: {
        pointId: { type: 'string', description: '수정할 수식점 ID (targets 목록의 ID)' },
        axis: { type: 'string', enum: ['x', 'y'], description: '변경할 축 (x: 가로, y: 세로)' },
        deltaMm: { type: 'number', description: '보정 변화량(mm). X 양수는 오른쪽, Y 양수는 아래쪽.' },
      },
      required: ['pointId', 'axis', 'deltaMm'],
    },
  },
  {
    name: 'reset_offset',
    description: '수식점의 X 또는 Y 축 보정값을 0으로 초기화합니다. 동그라미 안(targets)의 점만 변경할 수 있습니다.',
    strict: true,
    input_schema: {
      type: 'object',
      additionalProperties: false,
      properties: {
        pointId: { type: 'string', description: '보정을 초기화할 수식점 ID' },
        axis: { type: 'string', enum: ['x', 'y'], description: '초기화할 축' },
      },
      required: ['pointId', 'axis'],
    },
  },
  {
    name: 'move_free_point',
    description: '자유점을 X/Y 방향으로 지정한 mm만큼 이동합니다. 수식점이 아닌 자유점에만 사용합니다.',
    strict: true,
    input_schema: {
      type: 'object',
      additionalProperties: false,
      properties: {
        pointId: { type: 'string', description: '이동할 자유점 ID' },
        dxMm: { type: 'number', description: 'X 이동량(mm)' },
        dyMm: { type: 'number', description: 'Y 이동량(mm)' },
      },
      required: ['pointId', 'dxMm', 'dyMm'],
    },
  },
  {
    name: 'set_dimension',
    description: '대상 점이 참조하는 치수표 항목의 값을 새 mm 값으로 바꿉니다.',
    strict: true,
    input_schema: {
      type: 'object',
      additionalProperties: false,
      properties: {
        dimensionId: { type: 'string', description: '변경할 치수 ID' },
        valueMm: { type: 'number', description: '새 치수 값(mm, 0 이상)' },
      },
      required: ['dimensionId', 'valueMm'],
    },
  },
  {
    name: 'lock_axis',
    description: '수식점의 X 또는 Y 축을 잠그거나 잠금 해제합니다.',
    strict: true,
    input_schema: {
      type: 'object',
      additionalProperties: false,
      properties: {
        pointId: { type: 'string', description: '대상 수식점 ID' },
        axis: { type: 'string', enum: ['x', 'y'], description: '잠금 상태를 바꿀 축' },
        locked: { type: 'boolean', description: 'true면 잠금, false면 잠금 해제' },
      },
      required: ['pointId', 'axis', 'locked'],
    },
  },
  {
    name: 'match_segment_length',
    description: '대상 선(segmentId)의 길이를 참조 선(referenceSegmentId)과 같아지도록 점(pointId)을 한 축(axis)으로 조정합니다.',
    strict: true,
    input_schema: {
      type: 'object',
      additionalProperties: false,
      properties: {
        segmentId: { type: 'string', description: '길이를 바꿀 대상 선 ID (targets)' },
        referenceSegmentId: { type: 'string', description: '기준이 되는 참조 선 ID (references 또는 targets)' },
        pointId: { type: 'string', description: '조정할 대상 선 위의 점 ID (targets)' },
        axis: { type: 'string', enum: ['x', 'y'], description: '점을 이동할 축' },
      },
      required: ['segmentId', 'referenceSegmentId', 'pointId', 'axis'],
    },
  },
  {
    name: 'ask_clarification',
    description: '요청 대상이나 수치가 애매할 때 사용자에게 선택지와 함께 한국어로 되묻습니다. 요청당 최대 2회까지만 사용합니다.',
    strict: true,
    input_schema: {
      type: 'object',
      additionalProperties: false,
      properties: {
        question: { type: 'string', description: '사용자에게 보여 줄 짧은 한국어 질문' },
        options: {
          type: 'array',
          description: '선택 버튼 목록 (최소 1개)',
          items: {
            type: 'object',
            additionalProperties: false,
            properties: {
              label: { type: 'string', description: '선택지 버튼 텍스트' },
              elementId: {
                type: ['string', 'null'],
                description: '특정 점이나 선을 가리키면 해당 요소 ID, 아니면 null',
              },
            },
            required: ['label', 'elementId'],
          },
        },
      },
      required: ['question', 'options'],
    },
  },
  {
    name: 'cannot_do',
    description: '잠긴 축 이동, 선에 연결된 점 삭제, 영역 밖 요소 변경 등 불가능한 요청일 때 이유를 한국어로 알립니다.',
    strict: true,
    input_schema: {
      type: 'object',
      additionalProperties: false,
      properties: {
        reason: { type: 'string', description: '불가능한 이유 (한국어 한 문장)' },
      },
      required: ['reason'],
    },
  },
];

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

function parseCommandBlock(block: BetaToolUseBlock): AssistCommand | null {
  if (!isRecord(block.input)) return null;
  const input = block.input;

  switch (block.name) {
    case 'offset_point':
      return isNonEmptyString(input.pointId) && isAxis(input.axis) && isFiniteNumber(input.deltaMm)
        ? { type: 'offset_point', pointId: input.pointId, axis: input.axis, deltaMm: input.deltaMm }
        : null;
    case 'reset_offset':
      return isNonEmptyString(input.pointId) && isAxis(input.axis)
        ? { type: 'reset_offset', pointId: input.pointId, axis: input.axis }
        : null;
    case 'move_free_point':
      return isNonEmptyString(input.pointId) && isFiniteNumber(input.dxMm) && isFiniteNumber(input.dyMm)
        ? { type: 'move_free_point', pointId: input.pointId, dxMm: input.dxMm, dyMm: input.dyMm }
        : null;
    case 'set_dimension':
      return isNonEmptyString(input.dimensionId) && isFiniteNumber(input.valueMm)
        ? { type: 'set_dimension', dimensionId: input.dimensionId, valueMm: input.valueMm }
        : null;
    case 'lock_axis':
      return isNonEmptyString(input.pointId) && isAxis(input.axis) && typeof input.locked === 'boolean'
        ? { type: 'lock_axis', pointId: input.pointId, axis: input.axis, locked: input.locked }
        : null;
    case 'match_segment_length':
      return isNonEmptyString(input.segmentId) &&
        isNonEmptyString(input.referenceSegmentId) &&
        isNonEmptyString(input.pointId) &&
        isAxis(input.axis)
        ? {
            type: 'match_segment_length',
            segmentId: input.segmentId,
            referenceSegmentId: input.referenceSegmentId,
            pointId: input.pointId,
            axis: input.axis,
          }
        : null;
    default:
      return null;
  }
}

function parseClarification(block: BetaToolUseBlock): Extract<AssistReply, { kind: 'question' }> | null {
  if (!isRecord(block.input) || !isNonEmptyString(block.input.question) || !Array.isArray(block.input.options)) {
    return null;
  }
  const options: { label: string; elementId?: string }[] = [];
  for (const raw of block.input.options) {
    if (!isRecord(raw) || !isNonEmptyString(raw.label)) return null;
    if (raw.elementId !== undefined && raw.elementId !== null && typeof raw.elementId !== 'string') return null;
    const elementId = isNonEmptyString(raw.elementId) ? raw.elementId : undefined;
    options.push(elementId ? { label: raw.label.trim(), elementId } : { label: raw.label.trim() });
  }
  if (options.length === 0) return null;
  return { kind: 'question', question: block.input.question.trim(), options };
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

function invalidReply(message = '모델 응답을 해석할 수 없습니다. 다시 시도해 주세요.'): AssistOutcome {
  return { ok: false, error: { code: 'invalid-reply', message } };
}

/** Converts a BetaMessage from Claude into a validated AssistOutcome (PRD R13–R14). */
export function parseAssistMessage(message: BetaMessage, clarificationCount: number): AssistOutcome {
  if (message.stop_reason === 'refusal') {
    return {
      ok: false,
      error: {
        code: 'refusal',
        message: '요청이 정책에 따라 거절되었습니다. 표현을 바꿔 다시 시도해 주세요.',
      },
    };
  }

  const toolBlocks: BetaToolUseBlock[] = [];
  const textParts: string[] = [];
  for (const block of message.content) {
    if (block.type === 'tool_use') toolBlocks.push(block);
    else if (block.type === 'text' && block.text.trim()) textParts.push(block.text.trim());
  }

  if (toolBlocks.length === 0) return invalidReply();

  const cannotBlock = toolBlocks.find(b => b.name === 'cannot_do');
  if (cannotBlock) {
    if (!isRecord(cannotBlock.input) || !isNonEmptyString(cannotBlock.input.reason)) return invalidReply();
    return { ok: true, reply: { kind: 'cannot', reason: cannotBlock.input.reason.trim() } };
  }

  const clarifyBlock = toolBlocks.find(b => b.name === 'ask_clarification');
  if (clarifyBlock) {
    if (clarificationCount >= MAX_CLARIFICATIONS) {
      return {
        ok: true,
        reply: {
          kind: 'cannot',
          reason: '질문 횟수(최대 2회)를 초과했습니다. 도면에서 수정할 점이나 선을 직접 선택해 주세요.',
        },
      };
    }
    const parsed = parseClarification(clarifyBlock);
    return parsed ? { ok: true, reply: parsed } : invalidReply();
  }

  const commands: AssistCommand[] = [];
  for (const block of toolBlocks) {
    const command = parseCommandBlock(block);
    if (!command) return invalidReply();
    commands.push(command);
  }
  if (commands.length === 0) return invalidReply();

  const summary = textParts.join(' ').trim() || fallbackSummary(commands);
  return { ok: true, reply: { kind: 'commands', commands, summary } };
}
