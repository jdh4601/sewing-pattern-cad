import type { EvaluatedDocument, Id, PatternDocument, Result } from '../../model/document';
import { NotImplementedError } from '../notImplemented';
import type { AssistCommand, AssistRejection } from './types';

/** Task 25: a command may change only target ids; locked axes and referenced points are refused. */
export function validateAssistCommand(
  document: PatternDocument,
  evaluated: EvaluatedDocument,
  command: AssistCommand,
  targetIds: readonly Id[],
): Result<AssistCommand, AssistRejection> {
  void document;
  void evaluated;
  void command;
  void targetIds;
  throw new NotImplementedError('validateAssistCommand');
}
