import type { EvaluatedDocument, PatternDocument } from '../../model/document';
import { NotImplementedError } from '../notImplemented';
import type { LassoPath, LassoSelection } from './types';

/** Task 24: elements inside the circle, in sheet mm; independent of zoom. */
export function selectInLasso(
  document: PatternDocument,
  evaluated: EvaluatedDocument,
  path: LassoPath,
): LassoSelection {
  void document;
  void evaluated;
  void path;
  throw new NotImplementedError('selectInLasso');
}
