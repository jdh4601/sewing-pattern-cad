import type { EvaluatedDocument, Id, PatternDocument, Piece, Segment, Vec2 } from '../../model/document';
import { distance, translate } from '../geometry';
import { segmentPolyline } from '../segment';
import { buildPieceBoundsMap, toPointElement, toSegmentElement } from './describe';
import type { AssistElement, LassoPath, LassoSelection } from './types';

const EPS = 1e-6;

function pointToSegmentDistance(p: Vec2, a: Vec2, b: Vec2): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const lenSq = dx * dx + dy * dy;
  if (lenSq <= EPS * EPS) return distance(p, a);
  const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / lenSq));
  return Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy));
}

function cross(o: Vec2, a: Vec2, b: Vec2): number {
  return (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x);
}

function onSegment(a: Vec2, b: Vec2, p: Vec2): boolean {
  return (
    p.x >= Math.min(a.x, b.x) - EPS &&
    p.x <= Math.max(a.x, b.x) + EPS &&
    p.y >= Math.min(a.y, b.y) - EPS &&
    p.y <= Math.max(a.y, b.y) + EPS
  );
}

function segmentsIntersect(a1: Vec2, a2: Vec2, b1: Vec2, b2: Vec2): boolean {
  const d1 = cross(b1, b2, a1);
  const d2 = cross(b1, b2, a2);
  const d3 = cross(a1, a2, b1);
  const d4 = cross(a1, a2, b2);

  if (((d1 > EPS && d2 < -EPS) || (d1 < -EPS && d2 > EPS)) &&
      ((d3 > EPS && d4 < -EPS) || (d3 < -EPS && d4 > EPS))) {
    return true;
  }
  if (Math.abs(d1) <= EPS && onSegment(b1, b2, a1)) return true;
  if (Math.abs(d2) <= EPS && onSegment(b1, b2, a2)) return true;
  if (Math.abs(d3) <= EPS && onSegment(a1, a2, b1)) return true;
  if (Math.abs(d4) <= EPS && onSegment(a1, a2, b2)) return true;
  return false;
}

function pointInPolygon(p: Vec2, polygon: LassoPath): boolean {
  const n = polygon.length;
  if (n < 3) return false;
  let inside = false;
  for (let i = 0, j = n - 1; i < n; j = i++) {
    const a = polygon[j]!;
    const b = polygon[i]!;
    if (pointToSegmentDistance(p, a, b) <= EPS) return true;
    const crossesY = (a.y > p.y) !== (b.y > p.y);
    if (!crossesY) continue;
    const xAtY = a.x + ((p.y - a.y) * (b.x - a.x)) / (b.y - a.y);
    if (p.x < xAtY) inside = !inside;
  }
  return inside;
}

function polylineIntersectsPolygon(polyline: readonly Vec2[], polygon: LassoPath): boolean {
  for (const pt of polyline) {
    if (pointInPolygon(pt, polygon)) return true;
  }
  const polyLen = polygon.length;
  for (let i = 1; i < polyline.length; i++) {
    const s1 = polyline[i - 1]!;
    const s2 = polyline[i]!;
    for (let j = 0, k = polyLen - 1; j < polyLen; k = j++) {
      if (segmentsIntersect(s1, s2, polygon[k]!, polygon[j]!)) return true;
    }
  }
  return false;
}

function segmentToSegmentDistance(a1: Vec2, a2: Vec2, b1: Vec2, b2: Vec2): number {
  if (segmentsIntersect(a1, a2, b1, b2)) return 0;
  return Math.min(
    pointToSegmentDistance(a1, b1, b2),
    pointToSegmentDistance(a2, b1, b2),
    pointToSegmentDistance(b1, a1, a2),
    pointToSegmentDistance(b2, a1, a2),
  );
}

function polylineToPathDistance(polyline: readonly Vec2[], path: LassoPath): number {
  let best = Number.POSITIVE_INFINITY;
  if (path.length === 1) {
    const p = path[0]!;
    for (let i = 1; i < polyline.length; i++) {
      best = Math.min(best, pointToSegmentDistance(p, polyline[i - 1]!, polyline[i]!));
    }
    return best;
  }
  const closedCount = path.length >= 3 ? path.length : path.length - 1;
  for (let i = 1; i < polyline.length; i++) {
    const s1 = polyline[i - 1]!;
    const s2 = polyline[i]!;
    for (let j = 0; j < closedCount; j++) {
      const p1 = path[j]!;
      const p2 = path[(j + 1) % path.length]!;
      best = Math.min(best, segmentToSegmentDistance(s1, s2, p1, p2));
    }
  }
  return best;
}

function sheetSegmentPolyline(
  segment: Segment,
  evaluated: EvaluatedDocument,
  pieceMap: ReadonlyMap<Id, Piece>,
): Vec2[] | null {
  const piece = pieceMap.get(segment.pieceId);
  if (!piece) return null;
  const poly = segmentPolyline(segment, evaluated, 0.1);
  if (!poly.ok) return null;
  return poly.value.map(pt => translate(pt, piece.placement));
}

/** Task 24: elements inside the circle, in sheet mm; independent of zoom. */
export function selectInLasso(
  document: PatternDocument,
  evaluated: EvaluatedDocument,
  path: LassoPath,
): LassoSelection {
  if (path.length === 0) return { targets: [] };

  const pieceMap = new Map(document.pieces.map(p => [p.id, p]));
  const boundsMap = buildPieceBoundsMap(document, evaluated);
  const targets: AssistElement[] = [];

  if (path.length >= 3) {
    for (const point of document.points) {
      const piece = pieceMap.get(point.pieceId);
      const resolved = evaluated.points.get(point.id);
      if (!piece || !resolved) continue;
      const sheetPt = translate({ x: resolved.x.value, y: resolved.y.value }, piece.placement);
      if (pointInPolygon(sheetPt, path)) {
        targets.push(toPointElement(document, evaluated, point, boundsMap));
      }
    }
    for (const segment of document.segments) {
      const poly = sheetSegmentPolyline(segment, evaluated, pieceMap);
      if (!poly) continue;
      if (polylineIntersectsPolygon(poly, path)) {
        targets.push(toSegmentElement(document, evaluated, segment, boundsMap));
      }
    }
  }

  if (targets.length > 0) return { targets };

  let bestSegment: Segment | undefined;
  let bestDistance = Number.POSITIVE_INFINITY;
  for (const segment of document.segments) {
    const poly = sheetSegmentPolyline(segment, evaluated, pieceMap);
    if (!poly) continue;
    const dist = polylineToPathDistance(poly, path);
    if (dist < bestDistance) {
      bestDistance = dist;
      bestSegment = segment;
    }
  }

  return bestSegment
    ? { targets: [], nearestSuggestion: toSegmentElement(document, evaluated, bestSegment, boundsMap) }
    : { targets: [] };
}
