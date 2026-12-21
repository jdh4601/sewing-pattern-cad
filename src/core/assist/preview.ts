import type {
  EvaluatedDocument,
  Id,
  PatternDocument,
  Result,
} from '../../model/document';
import { segmentLength } from '../compare';
import { evaluateDocument } from '../evaluate';
import { movePoint, resetOffset, setAxisLock } from '../point';
import { validateCommandAgainstDocument } from './commands';
import { buildPieceBoundsMap, pointShortName } from './describe';
import type { AssistChange, AssistCommand, AssistRejection } from './types';

export interface AssistPreview {
  /** Document after all commands; apply it as one history entry (PRD R15). */
  next: PatternDocument;
  changes: AssistChange[];
}

interface StepOutcome {
  next: PatternDocument;
  nextEval: EvaluatedDocument;
  changes: AssistChange[];
}

const MATCH_STEPS = [0.25, 0.5, 1, 2, 4, 8, 16, 32, 64, 128, 256, 512, 1024, 2048];
const MATCH_TOLERANCE_MM = 1e-4;

function pointAxisLabel(
  document: PatternDocument,
  evaluated: EvaluatedDocument,
  pointId: Id,
  axis: 'x' | 'y',
  suffix?: string,
): string {
  const point = document.points.find(p => p.id === pointId);
  if (!point) return `${pointId} · ${axis.toUpperCase()}`;
  const piece = document.pieces.find(p => p.id === point.pieceId);
  const pieceName = piece?.name ?? '조각';
  const bounds = buildPieceBoundsMap(document, evaluated).get(point.pieceId);
  const shortName = pointShortName(point, pieceName, evaluated, bounds);
  const base = `${pieceName} · ${shortName} · ${axis.toUpperCase()}`;
  return suffix ? `${base} (${suffix})` : base;
}

function axisSnapshot(evaluated: EvaluatedDocument, pointId: Id, axis: 'x' | 'y') {
  const resolved = evaluated.points.get(pointId);
  const val = resolved ? resolved[axis] : { base: 0, offset: 0, value: 0 };
  return { base: val.base, offset: val.offset, value: val.value };
}

function applyAxisDelta(doc: PatternDocument, pointId: Id, axis: 'x' | 'y', delta: number): PatternDocument {
  return movePoint(doc, pointId, axis === 'x' ? { x: delta, y: 0 } : { x: 0, y: delta });
}

function singleAxisOutcome(
  current: PatternDocument,
  currentEval: EvaluatedDocument,
  next: PatternDocument,
  pointId: Id,
  axis: 'x' | 'y',
  suffix?: string,
): Result<StepOutcome, AssistRejection> {
  const nextEval = evaluateDocument(next);
  return {
    ok: true,
    value: {
      next,
      nextEval,
      changes: [{
        elementId: pointId,
        label: pointAxisLabel(current, currentEval, pointId, axis, suffix),
        before: axisSnapshot(currentEval, pointId, axis),
        after: axisSnapshot(nextEval, pointId, axis),
      }],
    },
  };
}

function bisectRoot(
  evalDiff: (delta: number) => number | null,
  lo: number,
  hi: number,
  fLo: number,
): number | null {
  let a = lo;
  let b = hi;
  let fa = fLo;
  for (let i = 0; i < 60; i++) {
    const mid = (a + b) / 2;
    const fMid = evalDiff(mid);
    if (fMid === null) return null;
    if (Math.abs(fMid) <= MATCH_TOLERANCE_MM || Math.abs(b - a) <= 1e-6) return mid;
    if ((fa <= 0 && fMid <= 0) || (fa >= 0 && fMid >= 0)) {
      a = mid;
      fa = fMid;
    } else {
      b = mid;
    }
  }
  return (a + b) / 2;
}

function minimizeAbsInBracket(
  evalDiff: (delta: number) => number | null,
  lo: number,
  hi: number,
): { d: number; f: number } | null {
  const phi = (Math.sqrt(5) - 1) / 2;
  let a = Math.min(lo, hi);
  let b = Math.max(lo, hi);
  let x1 = b - phi * (b - a);
  let x2 = a + phi * (b - a);
  let f1 = evalDiff(x1);
  let f2 = evalDiff(x2);
  if (f1 === null || f2 === null) return null;

  for (let i = 0; i < 60 && b - a > 1e-6; i++) {
    if (Math.abs(f1) < Math.abs(f2)) {
      b = x2;
      x2 = x1;
      f2 = f1;
      x1 = b - phi * (b - a);
      f1 = evalDiff(x1);
      if (f1 === null) return null;
    } else {
      a = x1;
      x1 = x2;
      f1 = f2;
      x2 = a + phi * (b - a);
      f2 = evalDiff(x2);
      if (f2 === null) return null;
    }
  }
  const mid = (a + b) / 2;
  const fMid = evalDiff(mid);
  return fMid === null ? null : { d: mid, f: fMid };
}

function findRootInDirection(
  evalDiff: (delta: number) => number | null,
  f0: number,
  sign: 1 | -1,
): number | null {
  let prevPrevD = 0;
  let prevD = 0;
  let prevF = f0;
  for (const step of MATCH_STEPS) {
    const d = sign * step;
    const f = evalDiff(d);
    if (f === null) continue;
    if (Math.abs(f) <= MATCH_TOLERANCE_MM) return d;
    if ((prevF < 0 && f > 0) || (prevF > 0 && f < 0)) {
      return bisectRoot(evalDiff, prevD, d, prevF);
    }
    if (Math.abs(f) > Math.abs(prevF) && prevD !== 0) {
      const min = minimizeAbsInBracket(evalDiff, prevPrevD, d);
      if (min && Math.abs(min.f) <= 0.01) return min.d;
      if (min && ((prevF < 0 && min.f > 0) || (prevF > 0 && min.f < 0))) {
        return bisectRoot(evalDiff, prevPrevD, min.d, evalDiff(prevPrevD) ?? prevF);
      }
    }
    prevPrevD = prevD;
    prevD = d;
    prevF = f;
  }
  return null;
}

function solveMatchDelta(
  doc: PatternDocument,
  command: Extract<AssistCommand, { type: 'match_segment_length' }>,
): Result<number, AssistRejection> {
  const evalDiff = (d: number): number | null => {
    const moved = applyAxisDelta(doc, command.pointId, command.axis, d);
    const nextEval = evaluateDocument(moved);
    const segLen = segmentLength(moved, nextEval, command.segmentId);
    const refLen = segmentLength(moved, nextEval, command.referenceSegmentId);
    return segLen.ok && refLen.ok ? segLen.value - refLen.value : null;
  };

  const f0 = evalDiff(0);
  if (f0 === null) {
    return { ok: false, error: { code: 'not-applicable', message: '선의 길이를 계산할 수 없습니다.' } };
  }
  if (Math.abs(f0) <= MATCH_TOLERANCE_MM) return { ok: true, value: 0 };

  const candidates = [findRootInDirection(evalDiff, f0, 1), findRootInDirection(evalDiff, f0, -1)]
    .filter((v): v is number => v !== null)
    .sort((a, b) => Math.abs(a) - Math.abs(b));

  const best = candidates[0];
  if (best === undefined) {
    return {
      ok: false,
      error: {
        code: 'not-applicable',
        message: '선택한 축으로 이동해서는 기준 선의 길이에 맞출 수 없습니다.',
      },
    };
  }
  return { ok: true, value: best };
}

function applyMoveFreePoint(
  current: PatternDocument,
  currentEval: EvaluatedDocument,
  command: Extract<AssistCommand, { type: 'move_free_point' }>,
): Result<StepOutcome, AssistRejection> {
  const next = movePoint(current, command.pointId, { x: command.dxMm, y: command.dyMm });
  const nextEval = evaluateDocument(next);
  const changes: AssistChange[] = [];
  if (command.dxMm !== 0 || command.dyMm === 0) {
    changes.push({
      elementId: command.pointId,
      label: pointAxisLabel(current, currentEval, command.pointId, 'x'),
      before: axisSnapshot(currentEval, command.pointId, 'x'),
      after: axisSnapshot(nextEval, command.pointId, 'x'),
    });
  }
  if (command.dyMm !== 0) {
    changes.push({
      elementId: command.pointId,
      label: pointAxisLabel(current, currentEval, command.pointId, 'y'),
      before: axisSnapshot(currentEval, command.pointId, 'y'),
      after: axisSnapshot(nextEval, command.pointId, 'y'),
    });
  }
  return { ok: true, value: { next, nextEval, changes } };
}

function applySetDimension(
  current: PatternDocument,
  currentEval: EvaluatedDocument,
  command: Extract<AssistCommand, { type: 'set_dimension' }>,
): Result<StepOutcome, AssistRejection> {
  const dim = current.dimensions.find(d => d.id === command.dimensionId)!;
  const next: PatternDocument = {
    ...current,
    dimensions: current.dimensions.map(d =>
      d.id === command.dimensionId ? { ...d, value: command.valueMm } : d,
    ),
  };
  const nextEval = evaluateDocument(next);
  if (nextEval.errors.length > currentEval.errors.length) {
    return {
      ok: false,
      error: {
        code: 'invalid-value',
        message: nextEval.errors[0]?.error.message ?? '치수 변경으로 수식 오류가 발생합니다.',
      },
    };
  }
  const changes: AssistChange[] = [{
    elementId: dim.id,
    label: dim.label ?? dim.name,
    before: { base: dim.value, offset: 0, value: dim.value },
    after: { base: command.valueMm, offset: 0, value: command.valueMm },
  }];
  for (const point of current.points) {
    for (const axis of ['x', 'y'] as const) {
      const before = axisSnapshot(currentEval, point.id, axis);
      const after = axisSnapshot(nextEval, point.id, axis);
      if (Math.abs(before.value - after.value) > 1e-6) {
        changes.push({
          elementId: point.id,
          label: pointAxisLabel(current, currentEval, point.id, axis),
          before,
          after,
        });
      }
    }
  }
  return { ok: true, value: { next, nextEval, changes } };
}

function applySingleCommand(
  current: PatternDocument,
  currentEval: EvaluatedDocument,
  command: AssistCommand,
): Result<StepOutcome, AssistRejection> {
  const valid = validateCommandAgainstDocument(current, currentEval, command, null);
  if (!valid.ok) return valid;

  switch (command.type) {
    case 'offset_point':
      return singleAxisOutcome(
        current,
        currentEval,
        applyAxisDelta(current, command.pointId, command.axis, command.deltaMm),
        command.pointId,
        command.axis,
      );
    case 'reset_offset':
      return singleAxisOutcome(
        current,
        currentEval,
        resetOffset(current, command.pointId, command.axis),
        command.pointId,
        command.axis,
      );
    case 'move_free_point':
      return applyMoveFreePoint(current, currentEval, command);
    case 'set_dimension':
      return applySetDimension(current, currentEval, command);
    case 'lock_axis':
      return singleAxisOutcome(
        current,
        currentEval,
        setAxisLock(current, command.pointId, command.axis, command.locked),
        command.pointId,
        command.axis,
        command.locked ? '잠금' : '잠금 해제',
      );
    case 'match_segment_length': {
      const solved = solveMatchDelta(current, command);
      if (!solved.ok) return solved;
      return singleAxisOutcome(
        current,
        currentEval,
        applyAxisDelta(current, command.pointId, command.axis, solved.value),
        command.pointId,
        command.axis,
      );
    }
  }
}

/** Task 25: apply validated commands to a copy and list what changes. Never mutates input. */
export function buildAssistPreview(
  document: PatternDocument,
  evaluated: EvaluatedDocument,
  commands: readonly AssistCommand[],
): Result<AssistPreview, AssistRejection> {
  if (commands.length === 0) {
    return { ok: false, error: { code: 'not-applicable', message: '적용할 명령이 없습니다.' } };
  }

  let current = structuredClone(document);
  let currentEval = evaluated;
  const changes: AssistChange[] = [];

  for (const command of commands) {
    const step = applySingleCommand(current, currentEval, command);
    if (!step.ok) return step;
    current = step.value.next;
    currentEval = step.value.nextEval;
    changes.push(...step.value.changes);
  }

  return { ok: true, value: { next: current, changes } };
}
