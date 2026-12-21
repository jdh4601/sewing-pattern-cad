import { evaluateDocument as coreEvaluateDocument } from '../core/evaluate';
import { NotImplementedError } from '../core/notImplemented';
import type { EvaluatedDocument, PatternDocument } from '../model/document';
import { evaluateDocumentWorkaround } from './workarounds/evaluateWorkaround';

/**
 * Single bridge between UI components and src/core.
 * Always calls src/core first; falls back to local UI workaround only when
 * Dev's implementation still throws NotImplementedError.
 */
export function evaluatePatternDocument(document: PatternDocument): EvaluatedDocument {
  try {
    return coreEvaluateDocument(document);
  } catch (error: unknown) {
    if (error instanceof NotImplementedError) {
      return evaluateDocumentWorkaround(document);
    }
    throw error;
  }
}
