import type { GeometryError, Id, PatternDocument, Result } from '../../model/document';
import { GeometryErrorCode } from '../../model/document';

export interface DocumentHistory {
  past: PatternDocument[];
  future: PatternDocument[];
  /** Snapshot captured at beginDrag so multi-frame drags commit as 1 undo entry. */
  transactionStart: PatternDocument | null;
}

const MAX_HISTORY = 100;

export function createHistory(): DocumentHistory {
  return { past: [], future: [], transactionStart: null };
}

export function pushHistory(history: DocumentHistory, previousDoc: PatternDocument): DocumentHistory {
  const nextPast = [...history.past, previousDoc];
  const trimmed = nextPast.length > MAX_HISTORY ? nextPast.slice(nextPast.length - MAX_HISTORY) : nextPast;
  return { past: trimmed, future: [], transactionStart: null };
}

export function beginHistoryTransaction(
  history: DocumentHistory,
  currentDoc: PatternDocument,
): DocumentHistory {
  return { ...history, transactionStart: currentDoc };
}

export function commitHistoryTransaction(
  history: DocumentHistory,
  finalDoc: PatternDocument,
): DocumentHistory {
  const start = history.transactionStart;
  if (!start || start === finalDoc) {
    return { ...history, transactionStart: null };
  }
  return pushHistory(history, start);
}

export function undoHistory(
  history: DocumentHistory,
  currentDoc: PatternDocument,
): { history: DocumentHistory; document: PatternDocument } | null {
  if (history.past.length === 0) return null;
  const previous = history.past[history.past.length - 1]!;
  return {
    document: previous,
    history: {
      past: history.past.slice(0, -1),
      future: [currentDoc, ...history.future],
      transactionStart: null,
    },
  };
}

export function redoHistory(
  history: DocumentHistory,
  currentDoc: PatternDocument,
): { history: DocumentHistory; document: PatternDocument } | null {
  if (history.future.length === 0) return null;
  const next = history.future[0]!;
  return {
    document: next,
    history: {
      past: [...history.past, currentDoc],
      future: history.future.slice(1),
      transactionStart: null,
    },
  };
}

/**
 * Deletes a point only if no segment references it (PLAN §8 task 09).
 */
export function deletePointWorkaround(
  document: PatternDocument,
  pointId: Id,
): Result<PatternDocument, GeometryError> {
  const referencing = document.segments.filter((s) => s.pointIds.includes(pointId));
  if (referencing.length > 0) {
    return {
      ok: false,
      error: {
        code: GeometryErrorCode.MissingReference,
        message: `선(${referencing.map((s) => s.id).join(', ')})에서 참조 중인 점은 삭제할 수 없습니다.`,
      },
    };
  }
  return {
    ok: true,
    value: {
      ...document,
      points: document.points.filter((p) => p.id !== pointId),
    },
  };
}

export function deleteSegmentWorkaround(document: PatternDocument, segmentId: Id): PatternDocument {
  return {
    ...document,
    segments: document.segments.filter((s) => s.id !== segmentId),
    pieces: document.pieces.map((piece) => ({
      ...piece,
      outline: piece.outline.filter((step) => step.segmentId !== segmentId),
      centerlineSegmentId:
        piece.centerlineSegmentId === segmentId ? undefined : piece.centerlineSegmentId,
    })),
  };
}
