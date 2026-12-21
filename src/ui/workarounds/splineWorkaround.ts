import type { CubicBezier, GeometryError, Result, Vec2 } from '../../model/document';
import { GeometryErrorCode } from '../../model/document';

function dist(a: Vec2, b: Vec2): number {
  return Math.hypot(b.x - a.x, b.y - a.y);
}

/** Natural chord-length cubic spline fallback used only while src/core/spline.ts throws NotImplementedError. */
export function interpolateSplineWorkaround(
  points: readonly Vec2[],
): Result<CubicBezier[], GeometryError> {
  if (points.length < 2) {
    return {
      ok: false,
      error: { code: GeometryErrorCode.MissingReference, message: '곡선에는 최소 2개의 점이 필요합니다.' },
    };
  }
  for (let i = 1; i < points.length; i += 1) {
    const prev = points[i - 1]!;
    const curr = points[i]!;
    if (dist(prev, curr) < 1e-6) {
      return {
        ok: false,
        error: {
          code: GeometryErrorCode.DuplicatePoint,
          message: '연속된 두 점의 좌표가 같습니다.',
          at: curr,
        },
      };
    }
  }
  if (points.length === 2) {
    const p0 = points[0]!;
    const p3 = points[1]!;
    return {
      ok: true,
      value: [
        {
          p0,
          c1: { x: p0.x + (p3.x - p0.x) / 3, y: p0.y + (p3.y - p0.y) / 3 },
          c2: { x: p0.x + ((p3.x - p0.x) * 2) / 3, y: p0.y + ((p3.y - p0.y) * 2) / 3 },
          p3,
        },
      ],
    };
  }

  // Compute chord-length Catmull-Rom / cubic Hermite tangents for smooth interpolation through every point
  const n = points.length;
  const chords: number[] = [];
  for (let i = 0; i < n - 1; i += 1) {
    chords.push(dist(points[i]!, points[i + 1]!));
  }
  const tangents: Vec2[] = [];
  for (let i = 0; i < n; i += 1) {
    if (i === 0) {
      const p0 = points[0]!;
      const p1 = points[1]!;
      const h0 = chords[0]!;
      tangents.push({ x: (p1.x - p0.x) / h0, y: (p1.y - p0.y) / h0 });
    } else if (i === n - 1) {
      const pn1 = points[n - 2]!;
      const pn = points[n - 1]!;
      const hn = chords[n - 2]!;
      tangents.push({ x: (pn.x - pn1.x) / hn, y: (pn.y - pn1.y) / hn });
    } else {
      const prev = points[i - 1]!;
      const next = points[i + 1]!;
      const span = chords[i - 1]! + chords[i]!;
      tangents.push({ x: (next.x - prev.x) / span, y: (next.y - prev.y) / span });
    }
  }

  const curves: CubicBezier[] = [];
  for (let i = 0; i < n - 1; i += 1) {
    const p0 = points[i]!;
    const p3 = points[i + 1]!;
    const h = chords[i]!;
    const t0 = tangents[i]!;
    const t1 = tangents[i + 1]!;
    curves.push({
      p0,
      c1: { x: p0.x + (t0.x * h) / 3, y: p0.y + (t0.y * h) / 3 },
      c2: { x: p3.x - (t1.x * h) / 3, y: p3.y - (t1.y * h) / 3 },
      p3,
    });
  }
  return { ok: true, value: curves };
}

export function bezierPointWorkaround(curve: CubicBezier, t: number): Vec2 {
  const u = 1 - t;
  const tt = t * t;
  const uu = u * u;
  const uuu = uu * u;
  const ttt = tt * t;
  return {
    x: uuu * curve.p0.x + 3 * uu * t * curve.c1.x + 3 * u * tt * curve.c2.x + ttt * curve.p3.x,
    y: uuu * curve.p0.y + 3 * uu * t * curve.c1.y + 3 * u * tt * curve.c2.y + ttt * curve.p3.y,
  };
}

function pointToLineDist(p: Vec2, a: Vec2, b: Vec2): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const lenSq = dx * dx + dy * dy;
  if (lenSq < 1e-12) return dist(p, a);
  const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / lenSq));
  return dist(p, { x: a.x + t * dx, y: a.y + t * dy });
}

function flattenSingleBezier(curve: CubicBezier, maxDev: number, out: Vec2[], depth = 0): void {
  const d1 = pointToLineDist(curve.c1, curve.p0, curve.p3);
  const d2 = pointToLineDist(curve.c2, curve.p0, curve.p3);
  if (Math.max(d1, d2) <= maxDev || depth >= 10) {
    out.push(curve.p3);
    return;
  }
  const mid = (a: Vec2, b: Vec2): Vec2 => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
  const p01 = mid(curve.p0, curve.c1);
  const p12 = mid(curve.c1, curve.c2);
  const p23 = mid(curve.c2, curve.p3);
  const p012 = mid(p01, p12);
  const p123 = mid(p12, p23);
  const p0123 = mid(p012, p123);
  flattenSingleBezier({ p0: curve.p0, c1: p01, c2: p012, p3: p0123 }, maxDev, out, depth + 1);
  flattenSingleBezier({ p0: p0123, c1: p123, c2: p23, p3: curve.p3 }, maxDev, out, depth + 1);
}

export function flattenCurvesWorkaround(
  curves: readonly CubicBezier[],
  maxDeviationMm = 0.1,
): Vec2[] {
  if (curves.length === 0) return [];
  const out: Vec2[] = [curves[0]!.p0];
  for (const curve of curves) {
    flattenSingleBezier(curve, maxDeviationMm, out);
  }
  return out;
}

export function curveLengthWorkaround(curves: readonly CubicBezier[]): number {
  let total = 0;
  const steps = 64;
  for (const curve of curves) {
    let prev = curve.p0;
    for (let i = 1; i <= steps; i += 1) {
      const curr = bezierPointWorkaround(curve, i / steps);
      total += dist(prev, curr);
      prev = curr;
    }
  }
  return total;
}
