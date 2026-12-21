import type { EvaluatedDocument, Id, PatternDocument, Vec2 } from '../model/document';
import { distance, pathMidpoint, translate } from './geometry';
import { segmentPolyline } from './segment';

export type SnapCandidate = { point: Vec2; distanceMm: number } & (
  | { kind: 'endpoint'; pointId: Id; pieceId: Id }
  | { kind: 'midpoint'; segmentId: Id; pieceId: Id }
  | { kind: 'grid' }
);

/** Sheet coordinates in mm. Only endpoints carry a reusable point reference. */
export function snapCandidates(
  doc: PatternDocument, evaluated: EvaluatedDocument, pointer: Vec2,
  radiusMm: number, gridMm = 10, excludePointId?: Id,
): SnapCandidate[] {
  const placements = new Map(doc.pieces.map(p => [p.id, p.placement]));
  const candidates: SnapCandidate[] = [];
  for (const { id, pieceId } of doc.points) {
    const p = evaluated.points.get(id), origin = placements.get(pieceId);
    if (!p || !origin || id === excludePointId) continue;
    const point = translate({ x: p.x.value, y: p.y.value }, origin);
    const distanceMm = distance(point, pointer);
    if (distanceMm <= radiusMm) candidates.push({ kind: 'endpoint', pointId: id, pieceId, point, distanceMm });
  }
  for (const segment of doc.segments) {
    const { id, pieceId } = segment;
    const origin = placements.get(pieceId);
    if (!origin || (excludePointId && segment.pointIds.includes(excludePointId))) continue;
    const path = segmentPolyline(segment, evaluated, 0.001);
    if (!path.ok) continue;
    const mid = pathMidpoint(path.value);
    if (!mid) continue;
    const point = translate(mid, origin);
    const distanceMm = distance(point, pointer);
    if (distanceMm <= radiusMm) candidates.push({ kind: 'midpoint', segmentId: id, pieceId, point, distanceMm });
  }
  if (gridMm > 0 && Number.isFinite(gridMm)) {
    const nearest = (v: number) => Math.round(v / gridMm) * gridMm || 0;
    const point = { x: nearest(pointer.x), y: nearest(pointer.y) };
    const distanceMm = distance(point, pointer);
    if (distanceMm <= radiusMm) candidates.push({ kind: 'grid', point, distanceMm });
  }
  return candidates.sort((a, b) => a.distanceMm - b.distanceMm);
}

export interface SnapOptions {
  radiusMm: number;
  gridStepMm: number;
  enableEndpoint: boolean;
  enableMidpoint: boolean;
  enableGrid: boolean;
  excludePointId?: Id;
  pieceId?: Id;
}

export interface SnapTarget {
  kind: SnapCandidate['kind'];
  point: Vec2;
  distanceMm: number;
  targetPointId?: Id;
  targetSegmentId?: Id;
  label: string;
}

/** Prefer connectable points, then midpoints, then grid alignment. */
export function findSnapTarget(
  doc: PatternDocument, evaluated: EvaluatedDocument, cursorDoc: Vec2, options: SnapOptions,
): SnapTarget | null {
  const { radiusMm, gridStepMm, excludePointId, pieceId } = options;
  const targets = snapCandidates(doc, evaluated, cursorDoc, radiusMm, gridStepMm, excludePointId)
    .filter(c => pieceId === undefined || c.kind === 'grid' || c.pieceId === pieceId);
  const end = options.enableEndpoint && targets.find(c => c.kind === 'endpoint');
  if (end) {
    const name = doc.points.find(p => p.id === end.pointId)?.label ?? end.pointId;
    return { ...end, targetPointId: end.pointId, label: '끝점 (' + name + ')' };
  }
  const mid = options.enableMidpoint && targets.find(c => c.kind === 'midpoint');
  if (mid) return { ...mid, targetSegmentId: mid.segmentId, label: '중점 (' + mid.segmentId + ')' };
  const grid = options.enableGrid && targets.find(c => c.kind === 'grid');
  return grid ? { ...grid, label: '격자' } : null;
}
