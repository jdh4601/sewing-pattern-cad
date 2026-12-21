import { describe, expect, it } from 'vitest';
import { flattenCurves } from '../../src/core/flatten';
import { curveLength } from '../../src/core/length';
import { bezierPoint, interpolateSpline } from '../../src/core/spline';
import type { Vec2 } from '../../src/model/document';
import {
  maximumSampledDeviation, referenceBezierPoint, referenceLength,
} from '../support/referenceSpline';

const samples = [
  { name: 'symmetric', points: [{ x: 0, y: 0 }, { x: 50, y: 65 }, { x: 100, y: 0 }] },
  { name: 'asymmetric', points: [{ x: -20, y: 10 }, { x: 40, y: -30 }, { x: 90, y: 40 }, { x: 120, y: 22 }] },
  { name: 'uneven spacing', points: [{ x: 0, y: 0 }, { x: 4, y: 3 }, { x: 65, y: -35 }, { x: 205, y: 18 }] },
];

function interpolate(points: readonly Vec2[]) {
  const result = interpolateSpline(points);
  if (!result.ok) throw new Error(result.error.message);
  return result.value;
}

describe.each(samples)('the $name spline', ({ points }) => {
  it('passes through the interpolation points in order within 0.01 mm', () => {
    const curves = interpolate(points);
    const first = curves[0];
    if (!first) throw new Error('No Bézier segments');
    expect(curves).toHaveLength(points.length - 1);
    const knots = [referenceBezierPoint(first, 0), ...curves.map((curve) =>
      referenceBezierPoint(curve, 1))];
    for (const [index, point] of points.entries()) {
      const knot = knots[index];
      if (!knot) throw new Error(`No knot at index ${index}`);
      expect(Math.hypot(knot.x - point.x, knot.y - point.y)).toBeLessThanOrEqual(0.01);
    }
    for (const [index, curve] of curves.entries()) {
      const knot = knots[index];
      if (!knot) throw new Error(`No knot at index ${index}`);
      const start = referenceBezierPoint(curve, 0);
      expect(Math.hypot(start.x - knot.x, start.y - knot.y)).toBeLessThanOrEqual(0.01);
    }
  });

  it('measures within 0.1 mm of independent Simpson integration', () => {
    const curves = interpolate(points);
    expect(Math.abs(curveLength(curves) - referenceLength(curves))).toBeLessThanOrEqual(0.1);
  });

  it('keeps sampled deviation at or below 0.1 mm and includes both endpoints', () => {
    const curves = interpolate(points);
    const polyline = flattenCurves(curves, 0.1);
    expect(polyline[0]).toEqual(points[0]);
    expect(polyline.at(-1)).toEqual(points.at(-1));
    expect(maximumSampledDeviation(curves, polyline)).toBeLessThanOrEqual(0.1);
  });
});

it('reduces a two-point spline to a straight segment of the Euclidean length', () => {
  const start = { x: 3, y: 7 };
  const end = { x: 33, y: 47 };
  const curves = interpolate([start, end]);
  expect(curves).toHaveLength(1);
  expect(maximumSampledDeviation(curves, [start, end])).toBeLessThanOrEqual(0.01);
  expect(Math.abs(curveLength(curves) - 50)).toBeLessThanOrEqual(0.1);
});

it('evaluates a cubic at endpoints and an interior parameter', () => {
  const curve = {
    p0: { x: 10, y: 20 }, c1: { x: 60, y: 110 },
    c2: { x: -20, y: 70 }, p3: { x: 95, y: 8 },
  };
  for (const t of [0, 0.37, 1]) {
    const actual = bezierPoint(curve, t);
    const expected = referenceBezierPoint(curve, t);
    expect(Math.hypot(actual.x - expected.x, actual.y - expected.y)).toBeLessThanOrEqual(0.001);
  }
});

it('rejects consecutive coincident interpolation points', () => {
  expect(interpolateSpline([{ x: 1, y: 2 }, { x: 1, y: 2 }, { x: 3, y: 6 }])).toMatchObject({
    ok: false, error: { code: 'duplicate-point' },
  });
});
