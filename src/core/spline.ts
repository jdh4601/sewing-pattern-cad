import type { CubicBezier, Result, GeometryError, Vec2 } from '../model/document';
import { solveTridiagonal, type Row } from './solve';

function offset(p: Vec2, v: Vec2, factor: number): Vec2 {
  return { x: p.x + factor * v.x, y: p.y + factor * v.y };
}

// Solve for first derivatives in chord-length coordinates. As in the reference,
// end derivatives default to zero. Interior rows equate the two second derivatives.
function tangents(lengths: number[], directions: Vec2[]): Vec2[] {
  if (lengths.length === 1) return [directions[0]!, directions[0]!];
  const end = { lower: 0, diagonal: 1, upper: 0, rhs: { x: 0, y: 0 } };
  const rows: Row[] = [end];
  for (let i = 1; i < lengths.length; i++) {
    const lower = lengths[i]!;
    const upper = lengths[i - 1]!;
    const a = directions[i - 1]!;
    const b = directions[i]!;
    rows.push({
      lower, upper, diagonal: 2 * (lower + upper),
      rhs: { x: 3 * (lower * a.x + upper * b.x), y: 3 * (lower * a.y + upper * b.y) },
    });
  }
  return solveTridiagonal([...rows, end]);
}

export function interpolateSpline(points: readonly Vec2[]): Result<CubicBezier[], GeometryError> {
  if (points.length < 2) {
    return { ok: false, error: { code: 'missing-reference', message: '점이 두 개 이상 필요합니다.' } };
  }
  const lengths: number[] = [];
  const directions: Vec2[] = [];
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1]!, b = points[i]!;
    const dx = b.x - a.x, dy = b.y - a.y;
    const length = Math.hypot(dx, dy);
    if (length === 0) return {
      ok: false, error: { code: 'duplicate-point', at: b, message: '연속된 점이 겹칩니다.' },
    };
    lengths.push(length);
    directions.push({ x: dx / length, y: dy / length });
  }
  const slopes = tangents(lengths, directions);
  const curves = lengths.map((length, i) => {
    const p0 = points[i]!, p3 = points[i + 1]!;
    const c1 = offset(p0, slopes[i]!, length / 3);
    const c2 = offset(p3, slopes[i + 1]!, -length / 3);
    return { p0, c1, c2, p3 };
  });
  return { ok: true, value: curves };
}

export function bezierPoint({ p0, c1, c2, p3 }: CubicBezier, t: number): Vec2 {
  const u = 1 - t;
  const component = (k: 'x' | 'y') =>
    u ** 3 * p0[k] + 3 * u * t * (u * c1[k] + t * c2[k]) + t ** 3 * p3[k];
  return { x: component('x'), y: component('y') };
}
