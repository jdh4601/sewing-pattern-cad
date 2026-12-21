import type { CubicBezier, Vec2 } from '../model/document';

function midpoint(a: Vec2, b: Vec2): Vec2 {
  return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
}

export function splitCurve({ p0, c1, c2, p3 }: CubicBezier): [CubicBezier, CubicBezier] {
  const a = midpoint(p0, c1), b = midpoint(c1, c2), c = midpoint(c2, p3);
  const d = midpoint(a, b), e = midpoint(b, c);
  const mid = midpoint(d, e);
  return [{ p0, c1: a, c2: d, p3: mid }, { p0: mid, c1: e, c2: c, p3 }];
}

function deviation(p: Vec2, a: Vec2, b: Vec2) {
  const x = b.x - a.x, y = b.y - a.y;
  const length = Math.hypot(x, y);
  if (!length) return Math.hypot(p.x - a.x, p.y - a.y);
  const projection = (p.x - a.x) * (x / length) + (p.y - a.y) * (y / length);
  const t = Math.max(0, Math.min(1, projection / length));
  return Math.hypot(p.x - a.x - t * x, p.y - a.y - t * y);
}

// The convex hull stays in the tolerance capsule around the finite chord
// if both handles do. Distance to the infinite line would miss reversals.
function append(points: Vec2[], curve: CubicBezier, tolerance: number, depth = 0) {
  const { p0, c1, c2, p3 } = curve;
  const error = Math.max(deviation(c1, p0, p3), deviation(c2, p0, p3));
  if (error <= tolerance || !Number.isFinite(error) || depth >= 20) {
    points.push(p3);
    return;
  }
  const [left, right] = splitCurve(curve);
  append(points, left, tolerance, depth + 1);
  append(points, right, tolerance, depth + 1);
}

export function flattenCurves(curves: readonly CubicBezier[], maxDeviationMm = 0.1): Vec2[] {
  const tolerance = Number.isFinite(maxDeviationMm) && maxDeviationMm > 0 ? maxDeviationMm : 0.1;
  const points: Vec2[] = [];
  for (const curve of curves) {
    const last = points.at(-1);
    if (last?.x !== curve.p0.x || last.y !== curve.p0.y) points.push(curve.p0);
    append(points, curve, tolerance);
  }
  return points;
}
