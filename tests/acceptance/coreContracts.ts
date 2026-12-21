/// <reference types="vite/client" />
import type { ExportError } from '../../src/core/exportCheck';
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
  doCommand(history: HistoryState, command: PatternDocument | ((document: PatternDocument) => PatternDocument)): HistoryState;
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

interface FileError {
  code: string;
  message: string;
}

interface ImportModule {
  loadDocument(json: unknown): Result<PatternDocument, FileError>;
}

interface DuplicateModule {
  duplicateDocument(document: PatternDocument, newId?: () => string): PatternDocument;
}

export const patternImport = import.meta.glob<ImportModule>('/src/core/import.ts', { eager: true })['/src/core/import.ts'];
export const duplication = import.meta.glob<DuplicateModule>('/src/core/duplicate.ts', { eager: true })['/src/core/duplicate.ts'];

interface FormatModule {
  serializeDocument(document: PatternDocument): string;
  parseDocument(json: string): Result<PatternDocument, FileError>;
}

export const format = import.meta.glob<FormatModule>('/src/core/format.ts', { eager: true })['/src/core/format.ts'];

export interface RecoveryStorage {
  read(): Promise<string | null>;
  write(json: string): Promise<void>;
}

interface RecoveryModule {
  loadRecovery(storage: RecoveryStorage): Promise<Result<PatternDocument | null, FileError>>;
  saveRecovery(storage: RecoveryStorage, document: PatternDocument): Promise<Result<void, FileError>>;
}

export const recovery = import.meta.glob<RecoveryModule>('/src/core/recovery.ts', { eager: true })['/src/core/recovery.ts'];

interface PrintBounds extends Vec2 {
  width: number;
  height: number;
}

interface PrintTile extends PrintBounds {
  page: number;
  row: number;
  column: number;
  rows: number;
  columns: number;
}

interface TilesModule {
  tileA4(bounds: PrintBounds): PrintTile[];
}

interface MarksModule {
  alignmentMarks(tile: PrintTile): Vec2[];
}

export const tiles = import.meta.glob<TilesModule>('/src/core/tiles.ts', { eager: true })['/src/core/tiles.ts'];
export const marks = import.meta.glob<MarksModule>('/src/core/marks.ts', { eager: true })['/src/core/marks.ts'];

interface PdfModule {
  writeTiledA4Pdf(
    document: PatternDocument,
    evaluated: EvaluatedDocument,
    options: { pieceIds: readonly string[]; fontBytes?: Uint8Array },
  ): Promise<Result<Uint8Array, ExportError>>;
  writeSinglePagePdf(
    document: PatternDocument,
    evaluated: EvaluatedDocument,
    options: { pieceIds: readonly string[]; fontBytes?: Uint8Array },
  ): Promise<Result<Uint8Array, ExportError>>;
}

export const pdf = import.meta.glob<PdfModule>('/src/core/pdf.ts', { eager: true })['/src/core/pdf.ts'];
