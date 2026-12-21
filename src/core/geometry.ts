import type { Vec2 } from '../model/document';

export function distance(a: Vec2, b: Vec2): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

export function translate(point: Vec2, placement: Vec2): Vec2 {
  return { x: point.x + placement.x, y: point.y + placement.y };
}

/** Halfway along the path, including unequal spans. */
export function pathMidpoint(points: readonly Vec2[]): Vec2 | undefined {
  let length = 0;
  for (let i = 1; i < points.length; i++) length += distance(points[i - 1]!, points[i]!);
  let remaining = length / 2;
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1]!, b = points[i]!;
    const span = distance(a, b);
    if (span > 0 && remaining <= span) {
      const t = remaining / span;
      return { x: a.x + t * (b.x - a.x), y: a.y + t * (b.y - a.y) };
    }
    remaining -= span;
  }
  return points.at(-1);
}
