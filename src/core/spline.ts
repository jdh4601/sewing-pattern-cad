import type { CubicBezier, Result, GeometryError, Vec2 } from '../model/document';
import { NotImplementedError } from './notImplemented';

/**
 * Chord-length parameterised interpolating cubic spline through every point
 * (reference/TBSpline.cpp 151–423). Two points → one straight Bézier.
 * Consecutive duplicate points → duplicate-point error.
 */
export function interpolateSpline(points: readonly Vec2[]): Result<CubicBezier[], GeometryError> {
  void points;
  throw new NotImplementedError('interpolateSpline');
}

/** Point on a Bézier at parameter t in [0, 1]. */
export function bezierPoint(curve: CubicBezier, t: number): Vec2 {
  void curve;
  void t;
  throw new NotImplementedError('bezierPoint');
}
