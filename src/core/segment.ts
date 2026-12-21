import type { EvaluatedDocument, GeometryError, Result, Segment, Vec2 } from '../model/document';
import { interpolateSpline } from './spline';
import { flattenCurves } from './flatten';

export function missing(message = '참조한 도형을 찾을 수 없습니다.'): Result<never, GeometryError> {
  return { ok: false, error: { code: 'missing-reference', message } };
}

export function segmentPoints(segment: Segment, evaluated: EvaluatedDocument): Result<Vec2[], GeometryError> {
  const points: Vec2[] = [];
  for (const id of segment.pointIds) {
    const point = evaluated.points.get(id);
    if (!point) return missing();
    points.push({ x: point.x.value, y: point.y.value });
  }
  if (points.length < 2 || (segment.kind === 'line' && points.length !== 2)) return missing();
  return { ok: true, value: points };
}

export function segmentPolyline(segment: Segment, evaluated: EvaluatedDocument, tolerance = 0.1) {
  const points = segmentPoints(segment, evaluated);
  if (!points.ok || segment.kind === 'line') return points;
  const curves = interpolateSpline(points.value);
  return curves.ok ? { ok: true as const, value: flattenCurves(curves.value, tolerance) } : curves;
}
