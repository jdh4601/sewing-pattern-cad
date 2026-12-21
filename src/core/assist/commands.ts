import type {
  EvaluatedDocument,
  Id,
  PatternDocument,
  PatternPoint,
  Result,
} from '../../model/document';
import { segmentLength } from '../compare';
import { collectNames, parseFormula } from '../formula';
import type { AssistCommand, AssistRejection } from './types';

function reject(code: AssistRejection['code'], message: string): Result<never, AssistRejection> {
  return { ok: false, error: { code, message } };
}

function isAxis(value: unknown): value is 'x' | 'y' {
  return value === 'x' || value === 'y';
}

function requireTargetPoint(
  document: PatternDocument,
  pointId: Id,
  targetSet: ReadonlySet<Id> | null,
): Result<PatternPoint, AssistRejection> {
  const point = document.points.find(p => p.id === pointId);
  if (!point) return reject('unknown-element', '지정한 점을 찾을 수 없습니다.');
  if (targetSet && !targetSet.has(pointId)) {
    return reject('not-a-target', '선택한 영역 밖의 점은 수정할 수 없습니다.');
  }
  return { ok: true, value: point };
}

function referencedNames(document: PatternDocument, expression: string): Set<string> {
  const varsByName = new Map(document.variables.map(v => [v.name, v.expression]));
  const seen = new Set<string>();
  const queue: string[] = [expression];

  while (queue.length > 0) {
    const expr = queue.pop()!;
    const parsed = parseFormula(expr);
    if (!parsed.ok) continue;
    for (const name of collectNames(parsed.value)) {
      if (seen.has(name)) continue;
      seen.add(name);
      const varExpr = varsByName.get(name);
      if (varExpr !== undefined) queue.push(varExpr);
    }
  }
  return seen;
}

function isDimensionTargeted(
  document: PatternDocument,
  dimensionId: Id,
  dimensionName: string,
  targetSet: ReadonlySet<Id>,
): boolean {
  if (targetSet.has(dimensionId)) return true;

  const targetPointIds = new Set<Id>(targetSet);
  for (const seg of document.segments) {
    if (!targetSet.has(seg.id)) continue;
    for (const pid of seg.pointIds) targetPointIds.add(pid);
  }

  for (const point of document.points) {
    if (!targetPointIds.has(point.id)) continue;
    if (point.x.kind === 'formula' && referencedNames(document, point.x.expression).has(dimensionName)) return true;
    if (point.y.kind === 'formula' && referencedNames(document, point.y.expression).has(dimensionName)) return true;
  }
  return false;
}

function validateFormulaAxisMove(
  point: PatternPoint,
  axis: 'x' | 'y',
  forReset: boolean,
): Result<void, AssistRejection> {
  const coord = point[axis];
  if (coord.kind !== 'formula') {
    return reject(
      'not-applicable',
      forReset ? '자유점에는 초기화할 보정값이 없습니다.' : '자유점에는 보정 이동을 적용할 수 없습니다.',
    );
  }
  if (coord.locked) {
    return reject(
      'locked-axis',
      forReset ? '잠긴 축의 보정은 초기화할 수 없습니다.' : '잠긴 축은 이동할 수 없습니다.',
    );
  }
  return { ok: true, value: undefined };
}

function validateFreeMove(
  document: PatternDocument,
  command: Extract<AssistCommand, { type: 'move_free_point' }>,
  targetSet: ReadonlySet<Id> | null,
): Result<AssistCommand, AssistRejection> {
  if (!Number.isFinite(command.dxMm) || !Number.isFinite(command.dyMm)) {
    return reject('invalid-value', '이동량은 유한한 숫자여야 합니다.');
  }
  const found = requireTargetPoint(document, command.pointId, targetSet);
  if (!found.ok) return found;
  const point = found.value;
  if (command.dxMm !== 0 && point.x.kind !== 'free') {
    return reject('not-applicable', '수식 축에는 자유점 이동을 적용할 수 없습니다.');
  }
  if (command.dyMm !== 0 && point.y.kind !== 'free') {
    return reject('not-applicable', '수식 축에는 자유점 이동을 적용할 수 없습니다.');
  }
  if (command.dxMm === 0 && command.dyMm === 0 && point.x.kind !== 'free' && point.y.kind !== 'free') {
    return reject('not-applicable', '수식점에는 자유점 이동을 적용할 수 없습니다.');
  }
  return { ok: true, value: command };
}

function validateSetDimension(
  document: PatternDocument,
  command: Extract<AssistCommand, { type: 'set_dimension' }>,
  targetSet: ReadonlySet<Id> | null,
): Result<AssistCommand, AssistRejection> {
  if (!Number.isFinite(command.valueMm) || command.valueMm < 0) {
    return reject('invalid-value', '치수 값은 0 이상의 유한한 숫자여야 합니다.');
  }
  const dim = document.dimensions.find(d => d.id === command.dimensionId);
  if (!dim) return reject('unknown-element', '지정한 치수를 찾을 수 없습니다.');
  if (targetSet && !isDimensionTargeted(document, dim.id, dim.name, targetSet)) {
    return reject('not-a-target', '선택한 영역과 관련 없는 치수는 변경할 수 없습니다.');
  }
  return { ok: true, value: command };
}

function validateMatchLength(
  document: PatternDocument,
  evaluated: EvaluatedDocument,
  command: Extract<AssistCommand, { type: 'match_segment_length' }>,
  targetSet: ReadonlySet<Id> | null,
): Result<AssistCommand, AssistRejection> {
  if (!isAxis(command.axis)) return reject('invalid-value', '축은 X 또는 Y여야 합니다.');
  if (command.segmentId === command.referenceSegmentId) {
    return reject('not-applicable', '같은 선끼리는 길이를 맞출 수 없습니다.');
  }
  const segment = document.segments.find(s => s.id === command.segmentId);
  const reference = document.segments.find(s => s.id === command.referenceSegmentId);
  if (!segment || !reference) return reject('unknown-element', '지정한 선을 찾을 수 없습니다.');
  const found = requireTargetPoint(document, command.pointId, targetSet);
  if (!found.ok) return found;
  if (!segment.pointIds.includes(command.pointId)) {
    return reject('not-applicable', '지정한 점이 대상 선에 포함되어 있지 않습니다.');
  }
  const coord = found.value[command.axis];
  if (coord.kind === 'formula' && coord.locked) {
    return reject('locked-axis', '잠긴 축은 이동할 수 없습니다.');
  }
  const segLen = segmentLength(document, evaluated, command.segmentId);
  const refLen = segmentLength(document, evaluated, command.referenceSegmentId);
  if (!segLen.ok || !refLen.ok) return reject('not-applicable', '선의 길이를 계산할 수 없습니다.');
  return { ok: true, value: command };
}

/** Validates a command against the document; when targetIds is null, skips lasso target check. */
export function validateCommandAgainstDocument(
  document: PatternDocument,
  evaluated: EvaluatedDocument,
  command: AssistCommand,
  targetIds: readonly Id[] | null,
): Result<AssistCommand, AssistRejection> {
  const targetSet = targetIds ? new Set(targetIds) : null;

  switch (command.type) {
    case 'offset_point': {
      if (!isAxis(command.axis) || !Number.isFinite(command.deltaMm)) {
        return reject('invalid-value', '유효한 축과 이동량(mm)을 입력하세요.');
      }
      const found = requireTargetPoint(document, command.pointId, targetSet);
      if (!found.ok) return found;
      const check = validateFormulaAxisMove(found.value, command.axis, false);
      return check.ok ? { ok: true, value: command } : check;
    }
    case 'reset_offset': {
      if (!isAxis(command.axis)) return reject('invalid-value', '축은 X 또는 Y여야 합니다.');
      const found = requireTargetPoint(document, command.pointId, targetSet);
      if (!found.ok) return found;
      const check = validateFormulaAxisMove(found.value, command.axis, true);
      return check.ok ? { ok: true, value: command } : check;
    }
    case 'move_free_point':
      return validateFreeMove(document, command, targetSet);
    case 'set_dimension':
      return validateSetDimension(document, command, targetSet);
    case 'lock_axis': {
      if (!isAxis(command.axis) || typeof command.locked !== 'boolean') {
        return reject('invalid-value', '축과 잠금 여부를 확인하세요.');
      }
      const found = requireTargetPoint(document, command.pointId, targetSet);
      if (!found.ok) return found;
      if (found.value[command.axis].kind !== 'formula') {
        return reject('not-applicable', '자유점의 축은 잠글 수 없습니다.');
      }
      return { ok: true, value: command };
    }
    case 'match_segment_length':
      return validateMatchLength(document, evaluated, command, targetSet);
    default:
      return reject('not-applicable', '지원하지 않는 명령입니다.');
  }
}

/** Task 25: a command may change only target ids; locked axes and referenced points are refused. */
export function validateAssistCommand(
  document: PatternDocument,
  evaluated: EvaluatedDocument,
  command: AssistCommand,
  targetIds: readonly Id[],
): Result<AssistCommand, AssistRejection> {
  return validateCommandAgainstDocument(document, evaluated, command, targetIds);
}
