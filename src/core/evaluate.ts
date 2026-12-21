import type { EvaluatedDocument, PatternDocument } from '../model/document';
import { NotImplementedError } from './notImplemented';

/**
 * Pipeline (PLAN §4): dimensions → variables (topological, cycle-checked)
 * → point base values + offsets. Errors are collected, never thrown.
 */
export function evaluateDocument(document: PatternDocument): EvaluatedDocument {
  void document;
  throw new NotImplementedError('evaluateDocument');
}
