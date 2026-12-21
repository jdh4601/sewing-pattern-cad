import type { Vec2 } from '../model/document';

export interface Row {
  lower: number;
  diagonal: number;
  upper: number;
  rhs: Vec2;
}

/** Thomas elimination for strictly diagonally dominant spline systems, both axes at once. */
export function solveTridiagonal(rows: readonly Row[]): Vec2[] {
  const factors: number[] = [];
  const result: Vec2[] = [];
  for (const { lower, diagonal, upper, rhs } of rows) {
    const pivot = diagonal - lower * (factors.at(-1) ?? 0);
    const previous = result.at(-1) ?? { x: 0, y: 0 };
    factors.push(upper / pivot);
    result.push({
      x: (rhs.x - lower * previous.x) / pivot,
      y: (rhs.y - lower * previous.y) / pivot,
    });
  }
  for (let i = result.length - 2; i >= 0; i--) {
    const next = result[i + 1]!;
    result[i]!.x -= factors[i]! * next.x;
    result[i]!.y -= factors[i]! * next.y;
  }
  return result;
}
