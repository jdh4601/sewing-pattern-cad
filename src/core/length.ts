import type { CubicBezier } from '../model/document';

function speed({ p0, c1, c2, p3 }: CubicBezier, t: number) {
  const u = 1 - t;
  const axis = (k: 'x' | 'y') =>
    u * u * (c1[k] - p0[k]) + 2 * u * t * (c2[k] - c1[k]) + t * t * (p3[k] - c2[k]);
  return 3 * Math.hypot(axis('x'), axis('y'));
}

// Five-point Gauss–Legendre quadrature on [a,b].
function integral(curve: CubicBezier, a: number, b: number) {
  const center = (a + b) / 2, half = (b - a) / 2;
  const pair = (x: number) => speed(curve, center - half * x) + speed(curve, center + half * x);
  return half * (128 / 225 * speed(curve, center) +
    0.4786286704993665 * pair(0.5384693101056831) +
    0.2369268850561891 * pair(0.906179845938664));
}

function adaptive(curve: CubicBezier, a: number, b: number, whole: number, tol: number, depth: number): number {
  const mid = (a + b) / 2;
  const left = integral(curve, a, mid), right = integral(curve, mid, b);
  const sum = left + right;
  if (!Number.isFinite(sum) || depth >= 24 ||
      Math.abs(sum - whole) <= Math.max(tol, Math.abs(sum) * 1e-13)) return sum;
  return adaptive(curve, a, mid, left, tol / 2, depth + 1) +
    adaptive(curve, mid, b, right, tol / 2, depth + 1);
}

// Two quadrature estimates can agree while both miss a short reversal.
// Split at the zeros of each component of the quadratic velocity first.
function turningPoints({ p0, c1, c2, p3 }: CubicBezier, axis: 'x' | 'y'): number[] {
  const u = c1[axis] - p0[axis], v = c2[axis] - c1[axis], w = p3[axis] - c2[axis];
  const a = u - 2 * v + w, b = 2 * (v - u), c = u;
  if (a === 0) return b === 0 ? [] : [-c / b];
  const discriminant = b * b - 4 * a * c;
  if (discriminant < 0) return [];
  if (discriminant === 0) return [-b / (2 * a)];
  const q = -0.5 * (b + (b < 0 ? -1 : 1) * Math.sqrt(discriminant));
  return [q / a, c / q];
}

function measure(curve: CubicBezier, budget: number) {
  const roots = [...turningPoints(curve, 'x'), ...turningPoints(curve, 'y')];
  const ends = roots.filter(t => t > 0 && t < 1).sort((a, b) => a - b);
  ends.push(1);
  let a = 0, result = 0;
  for (const b of ends) {
    if (a !== b) result += adaptive(curve, a, b, integral(curve, a, b), budget / ends.length, 0);
    a = b;
  }
  return result;
}

export function curveLength(curves: readonly CubicBezier[], toleranceMm = 0.001): number {
  const tolerance = Number.isFinite(toleranceMm) && toleranceMm > 0 ? toleranceMm : 0.001;
  const budget = tolerance / (10 * curves.length);
  return curves.reduce((sum, curve) => sum + measure(curve, budget), 0);
}
