import type { EvaluatedDocument, PatternDocument, Result } from '../../model/document';
import { NotImplementedError } from '../notImplemented';
import type { AssistChange, AssistCommand, AssistRejection } from './types';

export interface AssistPreview {
  /** Document after all commands; apply it as one history entry (PRD R15). */
  next: PatternDocument;
  changes: AssistChange[];
}

/** Task 25: apply validated commands to a copy and list what changes. Never mutates input. */
export function buildAssistPreview(
  document: PatternDocument,
  evaluated: EvaluatedDocument,
  commands: readonly AssistCommand[],
): Result<AssistPreview, AssistRejection> {
  void document;
  void evaluated;
  void commands;
  throw new NotImplementedError('buildAssistPreview');
}
