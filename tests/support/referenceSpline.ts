import type { CubicBezier, Vec2 } from '../../src/model/document';

export function referenceBezierPoint({ p0, c1, c2, p3 }: CubicBezier, t: number): Vec2 {
  const u = 1 - t;
  return {
    x: u ** 3 * p0.x + 3 * u ** 2 * t * c1.x + 3 * u * t ** 2 * c2.x + t ** 3 * p3.x,
    y: u ** 3 * p0.y + 3 * u ** 2 * t * c1.y + 3 * u * t ** 2 * c2.y + t ** 3 * p3.y,
  };
}

function speed({ p0, c1, c2, p3 }: CubicBezier, t: number): number {
  const u = 1 - t;
  return 3 * Math.hypot(
    u * u * (c1.x - p0.x) + 2 * u * t * (c2.x - c1.x) + t * t * (p3.x - c2.x),
    u * u * (c1.y - p0.y) + 2 * u * t * (c2.y - c1.y) + t * t * (p3.y - c2.y),
  );
}

/** Composite Simpson integration over each cubic, with an even interval count. */
export function referenceLength(curves: readonly CubicBezier[]): number {
  const intervals = 100_000;
  let length = 0;
  for (const curve of curves) {
    let sum = speed(curve, 0) + speed(curve, 1);
    for (let index = 1; index < intervals; index++) {
      sum += (index % 2 === 0 ? 2 : 4) * speed(curve, index / intervals);
    }
    length += sum / (3 * intervals);
  }
  return length;
}

function distanceToSegment(point: Vec2, from: Vec2, to: Vec2): number {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const lengthSquared = dx * dx + dy * dy;
  if (lengthSquared === 0) return Math.hypot(point.x - from.x, point.y - from.y);
  const projection = ((point.x - from.x) * dx + (point.y - from.y) * dy) / lengthSquared;
  const t = Math.max(0, Math.min(1, projection));
  return Math.hypot(point.x - from.x - t * dx, point.y - from.y - t * dy);
}

export function maximumSampledDeviation(curves: readonly CubicBezier[], polyline: readonly Vec2[]): number {
  if (curves.length === 0 || polyline.length < 2) throw new Error('A curve and a polyline are required');
  const edges = polyline.slice(1).map((to, index) => {
    const from = polyline[index];
    if (!from) throw new Error('Missing polyline vertex');
    return { from, to };
  });
  const intervals = 4096;
  let maximum = 0;
  for (const curve of curves) {
    for (let index = 0; index <= intervals; index++) {
      const point = referenceBezierPoint(curve, index / intervals);
      let nearest = Infinity;
      for (const { from, to } of edges) nearest = Math.min(nearest, distanceToSegment(point, from, to));
      maximum = Math.max(maximum, nearest);
    }
  }
  return maximum;
}
