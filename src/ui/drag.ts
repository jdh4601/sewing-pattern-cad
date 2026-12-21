import type { Id, PatternDocument, Vec2 } from '../model/document';
import { movePointDoc } from './coreAdapter';

export interface PointDragSession {
  pointId: Id;
  /** Document snapshot before drag began, used for ghost outline and single-step undo. */
  startDocument: PatternDocument;
  startDocPoint: Vec2;
}

export function beginPointDrag(
  document: PatternDocument,
  pointId: Id,
  startDocPoint: Vec2,
): PointDragSession {
  return {
    pointId,
    startDocument: document,
    startDocPoint,
  };
}

export function applyPointDragDelta(
  session: PointDragSession,
  currentDocPoint: Vec2,
): PatternDocument {
  const delta: Vec2 = {
    x: currentDocPoint.x - session.startDocPoint.x,
    y: currentDocPoint.y - session.startDocPoint.y,
  };
  return movePointDoc(session.startDocument, session.pointId, delta);
}

export function finishPointDrag(document: PatternDocument): PatternDocument {
  return document;
}
