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

export function curveLength(curves: readonly CubicBezier[], toleranceMm = 0.001): number {
  const tolerance = Number.isFinite(toleranceMm) && toleranceMm > 0 ? toleranceMm : 0.001;
  const budget = tolerance / (10 * curves.length);
  return curves.reduce((sum, curve) => sum + adaptive(curve, 0, 1, integral(curve, 0, 1), budget, 0), 0);
}
