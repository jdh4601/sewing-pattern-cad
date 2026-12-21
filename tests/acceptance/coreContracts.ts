/// <reference types="vite/client" />
import type { EvaluatedDocument, GeometryError, PatternDocument, Result, Vec2 } from '../../src/model/document';

// These interfaces mirror the public modules until they are merged into the QA branch.
interface PointModule {
  movePoint(document: PatternDocument, pointId: string, delta: Vec2): PatternDocument;
  resetOffset(document: PatternDocument, pointId: string, axis: 'x' | 'y'): PatternDocument;
}

interface CommandModule {
  deletePoint(document: PatternDocument, pointId: string): Result<PatternDocument, {
    code: string;
    segmentId?: string;
  }>;
}

interface HistoryState {
  readonly present: PatternDocument;
}

interface HistoryModule {
  createHistory(document: PatternDocument): HistoryState;
  doCommand(history: HistoryState, command: (document: PatternDocument) => PatternDocument): HistoryState;
  beginTransaction(history: HistoryState): HistoryState;
  cancelTransaction(history: HistoryState): HistoryState;
  commitTransaction(history: HistoryState): HistoryState;
  undo(history: HistoryState): HistoryState;
  redo(history: HistoryState): HistoryState;
}

export const point = import.meta.glob<PointModule>('/src/core/point.ts', { eager: true })['/src/core/point.ts'];
export const commands = import.meta.glob<CommandModule>('/src/core/commands.ts', { eager: true })['/src/core/commands.ts'];
export const history = import.meta.glob<HistoryModule>('/src/core/history.ts', { eager: true })['/src/core/history.ts'];

interface PieceModule {
  validatePiece(document: PatternDocument, evaluated: EvaluatedDocument, pieceId: string): Result<Vec2[], GeometryError>;
}

export const pieces = import.meta.glob<PieceModule>('/src/core/validate.ts', { eager: true })['/src/core/validate.ts'];
