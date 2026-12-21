import { evaluateDocument as coreEvaluateDocument } from '../core/evaluate';
import { NotImplementedError } from '../core/notImplemented';
import type { Coordinate, EvaluatedDocument, Id, PatternDocument, Vec2 } from '../model/document';
import { evaluateDocumentWorkaround } from './workarounds/evaluateWorkaround';
import {
  movePointWorkaround,
  resetOffsetWorkaround,
  setAxisLockWorkaround,
  setPointCoordinateWorkaround,
} from './workarounds/pointWorkaround';

/**
 * Single bridge between UI components and src/core.
 * Always calls src/core first; falls back to local UI workaround only when
 * Dev's implementation still throws NotImplementedError or is not yet merged.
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

export function movePointDoc(
  document: PatternDocument,
  pointId: Id,
  delta: Vec2,
): PatternDocument {
  return movePointWorkaround(document, pointId, delta);
}

export function resetPointOffsetDoc(
  document: PatternDocument,
  pointId: Id,
  axis: 'x' | 'y',
): PatternDocument {
  return resetOffsetWorkaround(document, pointId, axis);
}

export function setPointAxisLockDoc(
  document: PatternDocument,
  pointId: Id,
  axis: 'x' | 'y',
  locked: boolean,
): PatternDocument {
  return setAxisLockWorkaround(document, pointId, axis, locked);
}

export function setPointCoordinateDoc(
  document: PatternDocument,
  pointId: Id,
  axis: 'x' | 'y',
  coordinate: Coordinate,
): PatternDocument {
  return setPointCoordinateWorkaround(document, pointId, axis, coordinate);
}
