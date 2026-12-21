import type { EvaluatedDocument, PatternDocument } from '../../model/document';
import { NotImplementedError } from '../notImplemented';
import type { AssistContext, LassoSelection } from './types';

/**
 * Task 26: describe targets (inside the circle) and nearby references (outside) for the model.
 * Must not include dimension values (PRD R17).
 */
export function buildAssistContext(
  document: PatternDocument,
  evaluated: EvaluatedDocument,
  selection: LassoSelection,
  request: string,
  clarifications: AssistContext['clarifications'],
): AssistContext {
  void document;
  void evaluated;
  void selection;
  void request;
  void clarifications;
  throw new NotImplementedError('buildAssistContext');
}
