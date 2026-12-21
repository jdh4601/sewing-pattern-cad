import type { AssistPreview } from '../../core/assist/preview';
import type {
  AssistChange,
  AssistCommand,
  AssistContext,
  AssistElement,
  AssistRejection,
  LassoPath,
  LassoSelection,
} from '../../core/assist/types';
import { AssistElementKind } from '../../core/assist/types';
import { evaluateDocument } from '../../core/evaluate';
import { movePoint, resetOffset, setAxisLock } from '../../core/point';
import type {
  EvaluatedDocument,
  Id,
  PatternDocument,
  PatternPoint,
  Piece,
  Result,
  Segment,
  Vec2,
} from '../../model/document';

function pointInPolygon(pt: Vec2, polygon: readonly Vec2[]): boolean {
  if (polygon.length < 3) return false;
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const a = polygon[i]!;
    const b = polygon[j]!;
    const intersects =
      a.y > pt.y !== b.y > pt.y &&
      pt.x < ((b.x - a.x) * (pt.y - a.y)) / (b.y - a.y) + a.x;
    if (intersects) inside = !inside;
  }
  return inside;
}

function pointToSegmentDistance(pt: Vec2, a: Vec2, b: Vec2): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const lenSq = dx * dx + dy * dy;
  if (lenSq < 1e-12) return Math.hypot(pt.x - a.x, pt.y - a.y);
  const t = Math.max(0, Math.min(1, ((pt.x - a.x) * dx + (pt.y - a.y) * dy) / lenSq));
  return Math.hypot(pt.x - (a.x + t * dx), pt.y - (a.y + t * dy));
}

function describePoint(point: PatternPoint, piece: Piece | undefined): string {
  const pieceName = piece?.name ?? point.pieceId;
  const name = point.label ?? point.id;
  const isFormula = point.x.kind === 'formula' || point.y.kind === 'formula';
  const hasOffset =
    (point.x.kind === 'formula' && point.x.offset !== 0) ||
    (point.y.kind === 'formula' && point.y.offset !== 0);
  const state = !isFormula ? '자유점' : hasOffset ? '보정점' : '수식점';
  return `${pieceName} · ${name} · ${state}`;
}

function describeSegment(segment: Segment, piece: Piece | undefined): string {
  const pieceName = piece?.name ?? segment.pieceId;
  const role =
    segment.role === 'centerline' ? '중심선' : segment.role === 'guide' ? '보조선' : '외곽선';
  const kind = segment.kind === 'spline' ? '곡선' : '직선';
  return `${pieceName} · ${segment.id} · ${role} ${kind}`;
}

/** Fallback used only while src/core/assist/lasso.ts throws NotImplementedError. */
export function selectInLassoWorkaround(
  document: PatternDocument,
  evaluated: EvaluatedDocument,
  path: LassoPath,
): LassoSelection {
  const pieceById = new Map(document.pieces.map((p) => [p.id, p]));
  const targets: AssistElement[] = [];

  for (const point of document.points) {
    const piece = pieceById.get(point.pieceId);
    const resolved = evaluated.points.get(point.id);
    if (!piece || !resolved) continue;
    const sheetPt = {
      x: piece.placement.x + resolved.x.value,
      y: piece.placement.y + resolved.y.value,
    };
    if (pointInPolygon(sheetPt, path)) {
      targets.push({
        kind: AssistElementKind.Point,
        id: point.id,
        pieceId: point.pieceId,
        description: describePoint(point, piece),
      });
    }
  }

  let nearestSegment: { element: AssistElement; distance: number } | null = null;
  const center: Vec2 =
    path.length > 0
      ? {
          x: path.reduce((s, p) => s + p.x, 0) / path.length,
          y: path.reduce((s, p) => s + p.y, 0) / path.length,
        }
      : { x: 0, y: 0 };

  for (const seg of document.segments) {
    const piece = pieceById.get(seg.pieceId);
    if (!piece) continue;
    const pts = seg.pointIds
      .map((id) => evaluated.points.get(id))
      .filter((r): r is NonNullable<typeof r> => r !== undefined)
      .map((r) => ({ x: piece.placement.x + r.x.value, y: piece.placement.y + r.y.value }));
    if (pts.length < 2) continue;

    const midpoint = pts[Math.floor(pts.length / 2)]!;
    const inside = pts.some((p) => pointInPolygon(p, path)) || pointInPolygon(midpoint, path);
    const element: AssistElement = {
      kind: AssistElementKind.Segment,
      id: seg.id,
      pieceId: seg.pieceId,
      description: describeSegment(seg, piece),
    };
    if (inside) {
      targets.push(element);
    }
    let minDist = Infinity;
    for (let i = 0; i < pts.length - 1; i += 1) {
      minDist = Math.min(minDist, pointToSegmentDistance(center, pts[i]!, pts[i + 1]!));
    }
    if (!nearestSegment || minDist < nearestSegment.distance) {
      nearestSegment = { element, distance: minDist };
    }
  }

  if (targets.length === 0 && nearestSegment) {
    return { targets, nearestSuggestion: nearestSegment.element };
  }
  return { targets };
}

/** Fallback used only while src/core/assist/context.ts throws NotImplementedError. Never includes dimension values (PRD R17). */
export function buildAssistContextWorkaround(
  document: PatternDocument,
  _evaluated: EvaluatedDocument,
  selection: LassoSelection,
  request: string,
  clarifications: AssistContext['clarifications'],
): AssistContext {
  const pieceById = new Map(document.pieces.map((p) => [p.id, p]));
  const targetIds = new Set(selection.targets.map((t) => t.id));
  const references: AssistElement[] = [];

  for (const seg of document.segments) {
    if (targetIds.has(seg.id)) continue;
    references.push({
      kind: AssistElementKind.Segment,
      id: seg.id,
      pieceId: seg.pieceId,
      description: describeSegment(seg, pieceById.get(seg.pieceId)),
    });
  }

  return {
    request,
    targets: selection.targets,
    references,
    clarifications,
  };
}

/** Fallback used only while src/core/assist/commands.ts throws NotImplementedError. */
export function validateAssistCommandWorkaround(
  document: PatternDocument,
  _evaluated: EvaluatedDocument,
  command: AssistCommand,
  targetIds: readonly Id[],
): Result<AssistCommand, AssistRejection> {
  const allowed = new Set(targetIds);

  if (command.type === 'set_dimension') {
    const dim = document.dimensions.find((d) => d.id === command.dimensionId);
    if (!dim) {
      return { ok: false, error: { code: 'unknown-element', message: '치수를 찾을 수 없습니다.' } };
    }
    if (!Number.isFinite(command.valueMm) || command.valueMm <= 0) {
      return { ok: false, error: { code: 'invalid-value', message: '유효한 치수 값이 아닙니다.' } };
    }
    return { ok: true, value: command };
  }

  const point = document.points.find((p) => p.id === command.pointId);
  if (!point) {
    return { ok: false, error: { code: 'unknown-element', message: '지정한 점을 찾을 수 없습니다.' } };
  }
  if (!allowed.has(point.id)) {
    return {
      ok: false,
      error: { code: 'not-a-target', message: '영역 밖의 요소는 수정할 수 없습니다.' },
    };
  }
  if (command.type === 'offset_point' || command.type === 'reset_offset') {
    const axisCoord = point[command.axis];
    if (axisCoord.kind === 'formula' && axisCoord.locked) {
      return {
        ok: false,
        error: {
          code: 'locked-axis',
          message: `${command.axis.toUpperCase()}축이 잠겨 있어 이동할 수 없습니다.`,
        },
      };
    }
  }
  return { ok: true, value: command };
}

/** Fallback used only while src/core/assist/preview.ts throws NotImplementedError. */
export function buildAssistPreviewWorkaround(
  document: PatternDocument,
  evaluated: EvaluatedDocument,
  commands: readonly AssistCommand[],
): Result<AssistPreview, AssistRejection> {
  let next = document;
  const pieceById = new Map(document.pieces.map((p) => [p.id, p]));
  const changes: AssistChange[] = [];

  for (const cmd of commands) {
    if (cmd.type === 'offset_point') {
      const beforePt = evaluated.points.get(cmd.pointId);
      const pt = next.points.find((p) => p.id === cmd.pointId);
      if (!beforePt || !pt) {
        return { ok: false, error: { code: 'unknown-element', message: '점을 찾을 수 없습니다.' } };
      }
      const axisCoord = pt[cmd.axis];
      if (axisCoord.kind === 'formula' && axisCoord.locked) {
        return { ok: false, error: { code: 'locked-axis', message: '잠긴 축은 수정할 수 없습니다.' } };
      }
      const delta = cmd.axis === 'x' ? { x: cmd.deltaMm, y: 0 } : { x: 0, y: cmd.deltaMm };
      next = movePoint(next, cmd.pointId, delta);
      const afterEval = evaluateDocument(next);
      const afterPt = afterEval.points.get(cmd.pointId);
      if (afterPt) {
        const pieceName = pieceById.get(pt.pieceId)?.name ?? pt.pieceId;
        changes.push({
          elementId: cmd.pointId,
          label: `${pieceName} · ${pt.label ?? pt.id} · ${cmd.axis.toUpperCase()}`,
          before: beforePt[cmd.axis],
          after: afterPt[cmd.axis],
        });
      }
    } else if (cmd.type === 'reset_offset') {
      const beforePt = evaluated.points.get(cmd.pointId);
      const pt = next.points.find((p) => p.id === cmd.pointId);
      if (!beforePt || !pt) {
        return { ok: false, error: { code: 'unknown-element', message: '점을 찾을 수 없습니다.' } };
      }
      next = resetOffset(next, cmd.pointId, cmd.axis);
      const afterEval = evaluateDocument(next);
      const afterPt = afterEval.points.get(cmd.pointId);
      if (afterPt) {
        const pieceName = pieceById.get(pt.pieceId)?.name ?? pt.pieceId;
        changes.push({
          elementId: cmd.pointId,
          label: `${pieceName} · ${pt.label ?? pt.id} · ${cmd.axis.toUpperCase()}`,
          before: beforePt[cmd.axis],
          after: afterPt[cmd.axis],
        });
      }
    } else if (cmd.type === 'move_free_point') {
      const beforePt = evaluated.points.get(cmd.pointId);
      const pt = next.points.find((p) => p.id === cmd.pointId);
      if (!beforePt || !pt) {
        return { ok: false, error: { code: 'unknown-element', message: '점을 찾을 수 없습니다.' } };
      }
      next = movePoint(next, cmd.pointId, { x: cmd.dxMm, y: cmd.dyMm });
      const afterEval = evaluateDocument(next);
      const afterPt = afterEval.points.get(cmd.pointId);
      if (afterPt) {
        const pieceName = pieceById.get(pt.pieceId)?.name ?? pt.pieceId;
        if (cmd.dxMm !== 0) {
          changes.push({
            elementId: cmd.pointId,
            label: `${pieceName} · ${pt.label ?? pt.id} · X`,
            before: beforePt.x,
            after: afterPt.x,
          });
        }
        if (cmd.dyMm !== 0) {
          changes.push({
            elementId: cmd.pointId,
            label: `${pieceName} · ${pt.label ?? pt.id} · Y`,
            before: beforePt.y,
            after: afterPt.y,
          });
        }
      }
    } else if (cmd.type === 'lock_axis') {
      next = setAxisLock(next, cmd.pointId, cmd.axis, cmd.locked);
    } else if (cmd.type === 'set_dimension') {
      const dim = next.dimensions.find((d) => d.id === cmd.dimensionId);
      if (!dim) {
        return { ok: false, error: { code: 'unknown-element', message: '치수를 찾을 수 없습니다.' } };
      }
      const beforeVal = dim.value;
      next = {
        ...next,
        dimensions: next.dimensions.map((d) =>
          d.id === cmd.dimensionId ? { ...d, value: cmd.valueMm } : d,
        ),
      };
      changes.push({
        elementId: cmd.dimensionId,
        label: `치수 · ${dim.name}`,
        before: { base: beforeVal, offset: 0, value: beforeVal },
        after: { base: cmd.valueMm, offset: 0, value: cmd.valueMm },
      });
    }
  }

  return { ok: true, value: { next, changes } };
}

/** Fallback used only while src/ai/assistClient.ts describeAssistRequest throws NotImplementedError. */
export function describeAssistRequestWorkaround(context: AssistContext): string {
  return JSON.stringify(
    {
      model: 'claude-opus-5-5',
      request: context.request,
      targets: context.targets.map((t) => ({
        id: t.id,
        kind: t.kind,
        description: t.description,
      })),
      references: context.references.map((r) => ({
        id: r.id,
        kind: r.kind,
        description: r.description,
      })),
      clarifications: context.clarifications,
      note: '치수표의 신체 치수 값은 전송되지 않습니다.',
    },
    null,
    2,
  );
}
