import type { EvaluatedDocument, GeometryError, Id, PatternDocument, Result } from '../model/document';
import { distance } from './geometry';
import { curveLength } from './length';
import { missing, segmentPoints } from './segment';
import { interpolateSpline } from './spline';

export function segmentLength(
  doc: PatternDocument, evaluated: EvaluatedDocument, id: Id,
): Result<number, GeometryError> {
  const segment = doc.segments.find(s => s.id === id);
  if (!segment) return missing();
  const points = segmentPoints(segment, evaluated);
  if (!points.ok) return points;
  if (segment.kind === 'line') return { ok: true, value: distance(points.value[0]!, points.value[1]!) };
  const curves = interpolateSpline(points.value);
  return curves.ok ? { ok: true, value: curveLength(curves.value) } : curves;
}

export interface Comparison {
  first: number;
  second: number;
  /** Absolute difference in millimetres. */
  difference: number;
}

export function compareSegments(
  doc: PatternDocument, evaluated: EvaluatedDocument, firstId: Id, secondId: Id,
): Result<Comparison, GeometryError> {
  const first = segmentLength(doc, evaluated, firstId);
  if (!first.ok) return first;
  const second = firstId === secondId ? first : segmentLength(doc, evaluated, secondId);
  if (!second.ok) return second;
  const difference = Math.abs(first.value - second.value);
  return { ok: true, value: { first: first.value, second: second.value, difference } };
}
