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
