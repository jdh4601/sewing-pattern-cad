import type { CubicBezier } from '../model/document';
import { NotImplementedError } from './notImplemented';

/** Arc length in mm, accurate to `toleranceMm`. Independent of zoom. */
export function curveLength(curves: readonly CubicBezier[], toleranceMm = 0.001): number {
  void curves;
  void toleranceMm;
  throw new NotImplementedError('curveLength');
}
