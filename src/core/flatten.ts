import type { CubicBezier, Vec2 } from '../model/document';
import { NotImplementedError } from './notImplemented';

/** Polyline whose max deviation from the curves is ≤ maxDeviationMm; includes both end points. */
export function flattenCurves(curves: readonly CubicBezier[], maxDeviationMm = 0.1): Vec2[] {
  void curves;
  void maxDeviationMm;
  throw new NotImplementedError('flattenCurves');
}
