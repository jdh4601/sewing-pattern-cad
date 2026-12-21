import type { EvaluatedDocument, Id, PatternDocument, Vec2 } from '../../model/document';

export type SnapKind = 'endpoint' | 'midpoint' | 'grid';

export interface SnapTarget {
  kind: SnapKind;
  /** Document-space snapped coordinates (including piece placement). */
  point: Vec2;
  targetPointId?: Id;
  targetSegmentId?: Id;
  distanceMm: number;
  label: string;
}

export interface SnapOptions {
  radiusMm: number;
  gridStepMm: number;
  enableEndpoint: boolean;
  enableMidpoint: boolean;
  enableGrid: boolean;
  excludePointId?: Id;
}

export function findSnapTargetWorkaround(
  document: PatternDocument,
  evaluated: EvaluatedDocument,
  cursorDoc: Vec2,
  options: SnapOptions,
): SnapTarget | null {
  const pieceById = new Map(document.pieces.map((p) => [p.id, p]));

  if (options.enableEndpoint) {
    let best: SnapTarget | null = null;
    for (const point of document.points) {
      if (point.id === options.excludePointId) continue;
      const piece = pieceById.get(point.pieceId);
      const resolved = evaluated.points.get(point.id);
      if (!piece || !resolved) continue;
      const abs: Vec2 = {
        x: piece.placement.x + resolved.x.value,
        y: piece.placement.y + resolved.y.value,
      };
      const dist = Math.hypot(abs.x - cursorDoc.x, abs.y - cursorDoc.y);
      if (dist <= options.radiusMm && (!best || dist < best.distanceMm)) {
        best = {
          kind: 'endpoint',
          point: abs,
          targetPointId: point.id,
          distanceMm: dist,
          label: `끝점 (${point.label ?? point.id})`,
        };
      }
    }
    if (best) return best;
  }

  if (options.enableMidpoint) {
    let best: SnapTarget | null = null;
    for (const seg of document.segments) {
      if (seg.pointIds.length < 2) continue;
      const piece = pieceById.get(seg.pieceId);
      if (!piece) continue;
      const pFirst = evaluated.points.get(seg.pointIds[0]!);
      const pLast = evaluated.points.get(seg.pointIds[seg.pointIds.length - 1]!);
      if (!pFirst || !pLast) continue;
      const mid: Vec2 = {
        x: piece.placement.x + (pFirst.x.value + pLast.x.value) / 2,
        y: piece.placement.y + (pFirst.y.value + pLast.y.value) / 2,
      };
      const dist = Math.hypot(mid.x - cursorDoc.x, mid.y - cursorDoc.y);
      if (dist <= options.radiusMm && (!best || dist < best.distanceMm)) {
        best = {
          kind: 'midpoint',
          point: mid,
          targetSegmentId: seg.id,
          distanceMm: dist,
          label: `중점 (${seg.id})`,
        };
      }
    }
    if (best) return best;
  }

  if (options.enableGrid && options.gridStepMm > 0) {
    const snapped: Vec2 = {
      x: Math.round(cursorDoc.x / options.gridStepMm) * options.gridStepMm,
      y: Math.round(cursorDoc.y / options.gridStepMm) * options.gridStepMm,
    };
    const dist = Math.hypot(snapped.x - cursorDoc.x, snapped.y - cursorDoc.y);
    if (dist <= options.radiusMm) {
      return {
        kind: 'grid',
        point: snapped,
        distanceMm: dist,
        label: `격자 (${snapped.x}, ${snapped.y})`,
      };
    }
  }

  return null;
}
