import type { AssistClient } from '../ai/assistClient';
import { validateAssistCommand } from '../core/assist/commands';
import { buildAssistContext } from '../core/assist/context';
import { selectInLasso } from '../core/assist/lasso';
import type { AssistPreview } from '../core/assist/preview';
import { buildAssistPreview } from '../core/assist/preview';
import type {
  AssistChange,
  AssistCommand,
  AssistContext,
  AssistElement,
  AssistRejection,
  LassoPath,
  LassoSelection,
} from '../core/assist/types';
import type { CommandError } from '../core/commands';
import { deletePoint } from '../core/commands';
import { NotImplementedError } from '../core/notImplemented';
import { compareSegments } from '../core/compare';
import { duplicateDocument } from '../core/duplicate';
import type { DxfOptions } from '../core/dxf';
import { writeDxf } from '../core/dxf';
import { evaluateDocument } from '../core/evaluate';
import type { ExportBlockReason } from '../core/exportCheck';
import { checkExportReadiness } from '../core/exportCheck';
import { flattenCurves } from '../core/flatten';
import { serializeDocument } from '../core/format';
import { distance } from '../core/geometry';
import type { History } from '../core/history';
import {
  beginTransaction,
  cancelTransaction,
  commitTransaction,
  createHistory,
  doCommand,
  redo,
  undo,
} from '../core/history';
import type { FileError } from '../core/import';
import { parseDocument } from '../core/import';
import { curveLength } from '../core/length';
import {
  movePoint,
  resetOffset,
  setAxisLock,
  setPointCoordinate,
} from '../core/point';
import type { RecoveryError, RecoveryStorage } from '../core/recovery';
import {
  IndexedDBRecoveryStorage,
  loadRecovery,
  saveRecovery,
} from '../core/recovery';
import { segmentPoints } from '../core/segment';
import type { SnapOptions, SnapTarget } from '../core/snap';
import { findSnapTarget } from '../core/snap';
import { bezierPoint, interpolateSpline } from '../core/spline';
import { formatLength, parseLength } from '../core/units';
import { validateDocumentPieces } from '../core/validate';
import type {
  Coordinate,
  CubicBezier,
  DisplayUnit,
  DocumentError,
  EvaluatedDocument,
  GeometryError,
  Id,
  PatternDocument,
  Result,
  Segment,
  Vec2,
} from '../model/document';
import { SegmentKind } from '../model/document';
import {
  buildAssistContextWorkaround,
  buildAssistPreviewWorkaround,
  describeAssistRequestWorkaround,
  selectInLassoWorkaround,
  validateAssistCommandWorkaround,
} from './workarounds/assistWorkaround';

export type {
  AssistChange,
  AssistClient,
  AssistCommand,
  AssistContext,
  AssistElement,
  AssistPreview,
  AssistRejection,
  CommandError,
  DxfOptions,
  ExportBlockReason,
  FileError,
  History as DocumentHistory,
  LassoPath,
  LassoSelection,
  RecoveryError,
  RecoveryStorage,
  SnapOptions,
  SnapTarget,
};

export {
  beginTransaction,
  cancelTransaction,
  commitTransaction,
  createHistory,
  doCommand,
  parseLength,
  redo,
  undo,
};

export function evaluatePatternDocument(document: PatternDocument): EvaluatedDocument {
  return evaluateDocument(document);
}

export function interpolateSplineDoc(
  points: readonly Vec2[],
): Result<CubicBezier[], GeometryError> {
  return interpolateSpline(points);
}

export function bezierPointDoc(curve: CubicBezier, t: number): Vec2 {
  return bezierPoint(curve, t);
}

export function curveLengthDoc(curves: readonly CubicBezier[], toleranceMm = 0.001): number {
  return curveLength(curves, toleranceMm);
}

export function flattenCurvesDoc(curves: readonly CubicBezier[], maxDeviationMm = 0.1): Vec2[] {
  return flattenCurves(curves, maxDeviationMm);
}

export interface SegmentMeasurement {
  lengthMm: number;
  flattenedCount: number;
  error?: GeometryError;
}

export function measureSegmentDoc(
  segment: Segment,
  evaluated: EvaluatedDocument,
): SegmentMeasurement | null {
  const ptsResult = segmentPoints(segment, evaluated);
  if (!ptsResult.ok) {
    return { lengthMm: 0, flattenedCount: 0, error: ptsResult.error };
  }
  const pts = ptsResult.value;
  if (segment.kind === SegmentKind.Line) {
    return {
      lengthMm: distance(pts[0]!, pts[1]!),
      flattenedCount: 1,
    };
  }
  const spline = interpolateSpline(pts);
  if (!spline.ok) {
    return { lengthMm: 0, flattenedCount: 0, error: spline.error };
  }
  const flat = flattenCurves(spline.value, 0.1);
  return {
    lengthMm: curveLength(spline.value, 0.001),
    flattenedCount: Math.max(0, flat.length - 1),
  };
}

export function writeDxfDoc(
  document: PatternDocument,
  evaluated: EvaluatedDocument,
  options: DxfOptions,
) {
  return writeDxf(document, evaluated, options);
}

export function movePointDoc(
  document: PatternDocument,
  pointId: Id,
  delta: Vec2,
): PatternDocument {
  return movePoint(document, pointId, delta);
}

export function resetPointOffsetDoc(
  document: PatternDocument,
  pointId: Id,
  axis: 'x' | 'y',
): PatternDocument {
  return resetOffset(document, pointId, axis);
}

export function setPointAxisLockDoc(
  document: PatternDocument,
  pointId: Id,
  axis: 'x' | 'y',
  locked: boolean,
): PatternDocument {
  return setAxisLock(document, pointId, axis, locked);
}

export function setPointCoordinateDoc(
  document: PatternDocument,
  pointId: Id,
  axis: 'x' | 'y',
  coordinate: Coordinate,
): PatternDocument {
  return setPointCoordinate(document, pointId, axis, coordinate);
}

export function deletePointDoc(
  document: PatternDocument,
  pointId: Id,
): Result<PatternDocument, CommandError> {
  return deletePoint(document, pointId);
}

export function deleteSegmentDoc(document: PatternDocument, segmentId: Id): PatternDocument {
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

export function findSnapTargetDoc(
  document: PatternDocument,
  evaluated: EvaluatedDocument,
  cursorDoc: Vec2,
  options: SnapOptions,
): SnapTarget | null {
  return findSnapTarget(document, evaluated, cursorDoc, options);
}

export function validateDocumentPiecesDoc(
  document: PatternDocument,
  evaluated: EvaluatedDocument,
): DocumentError[] {
  return validateDocumentPieces(document, evaluated);
}

export function duplicateDocumentDoc(document: PatternDocument): PatternDocument {
  const copy = duplicateDocument(document);
  const title = copy.meta.title.endsWith('(복사본)')
    ? copy.meta.title
    : `${copy.meta.title} (복사본)`;
  return {
    ...copy,
    meta: { ...copy.meta, title },
  };
}

export interface SegmentComparison {
  segmentA: Id;
  segmentB: Id;
  lengthAMm: number;
  lengthBMm: number;
  /** Signed difference (lengthA - lengthB) in mm. */
  diff: number;
  /** Absolute difference in mm from core compareSegments. */
  absDiff: number;
}

export function compareSegmentsDoc(
  document: PatternDocument,
  evaluated: EvaluatedDocument,
  segAId: Id,
  segBId: Id,
): SegmentComparison | null {
  const res = compareSegments(document, evaluated, segAId, segBId);
  if (!res.ok) return null;
  return {
    segmentA: segAId,
    segmentB: segBId,
    lengthAMm: res.value.first,
    lengthBMm: res.value.second,
    diff: res.value.first - res.value.second,
    absDiff: res.value.difference,
  };
}

export function formatDisplayLength(mm: number, unit: DisplayUnit): string {
  return `${formatLength(mm, unit, 2)} ${unit}`;
}

export function serializeDocumentDoc(document: PatternDocument): string {
  return serializeDocument(document);
}

export function parseDocumentDoc(raw: string): Result<PatternDocument, FileError> {
  return parseDocument(raw);
}

export interface RecoverySnapshot {
  document: PatternDocument;
  savedAt: string;
}

export interface UiRecoveryStore {
  save: (document: PatternDocument) => Promise<Result<void, RecoveryError>>;
  load: () => Promise<Result<RecoverySnapshot | null, RecoveryError>>;
  clear: () => Promise<Result<void, RecoveryError>>;
}

const LOCAL_RECOVERY_KEY = 'sewing-pattern-cad:auto-recovery:v1';
const LOCAL_RECOVERY_TIME_KEY = 'sewing-pattern-cad:auto-recovery-time:v1';

class LocalStorageRecoveryAdapter implements RecoveryStorage {
  async read(): Promise<string | null> {
    if (typeof window === 'undefined' || !window.localStorage) return null;
    return window.localStorage.getItem(LOCAL_RECOVERY_KEY);
  }
  async write(json: string): Promise<void> {
    if (typeof window === 'undefined' || !window.localStorage) return;
    window.localStorage.setItem(LOCAL_RECOVERY_KEY, json);
  }
  clear(): void {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.removeItem(LOCAL_RECOVERY_KEY);
      window.localStorage.removeItem(LOCAL_RECOVERY_TIME_KEY);
    }
  }
}

export function createBrowserRecoveryStorage(): UiRecoveryStore {
  const useIdb = typeof window !== 'undefined' && typeof window.indexedDB !== 'undefined';
  const localAdapter = new LocalStorageRecoveryAdapter();
  const storage: RecoveryStorage = useIdb
    ? new IndexedDBRecoveryStorage(window.indexedDB, 'sewing-pattern-cad-recovery')
    : localAdapter;

  return {
    async save(document) {
      const res = await saveRecovery(storage, document);
      if (res.ok && typeof window !== 'undefined' && window.localStorage) {
        try {
          window.localStorage.setItem(LOCAL_RECOVERY_TIME_KEY, new Date().toISOString());
        } catch {
          // Timestamp metadata is best-effort
        }
      }
      return res;
    },
    async load() {
      const res = await loadRecovery(storage);
      if (!res.ok) return res;
      if (!res.value) return { ok: true, value: null };
      let savedAt = new Date().toISOString();
      try {
        if (typeof window !== 'undefined' && window.localStorage) {
          savedAt = window.localStorage.getItem(LOCAL_RECOVERY_TIME_KEY) ?? savedAt;
        }
      } catch {
        // Ignore storage read failure
      }
      return { ok: true, value: { document: res.value, savedAt } };
    },
    async clear() {
      try {
        if (useIdb) {
          await new Promise<void>((resolve, reject) => {
            const req = window.indexedDB.deleteDatabase('sewing-pattern-cad-recovery');
            req.onsuccess = () => resolve();
            req.onerror = () => reject(req.error);
            req.onblocked = () => resolve();
          });
        }
        localAdapter.clear();
        return { ok: true, value: undefined };
      } catch (cause) {
        return {
          ok: false,
          error: { code: 'write-failed', message: '자동 복구본 삭제에 실패했습니다.', cause },
        };
      }
    },
  };
}

export interface ExportReadiness {
  ok: boolean;
  reasons: ExportBlockReason[];
}

export function checkExportReadinessDoc(
  document: PatternDocument,
  evaluated: EvaluatedDocument,
  pieceIds: readonly Id[],
): ExportReadiness {
  return checkExportReadiness(document, evaluated, pieceIds);
}

export interface PdfExportOptions {
  pieceIds: readonly Id[];
  mode: 'single' | 'a4-tiled';
  fontBytes?: Uint8Array;
}

export async function writePdfDoc(
  document: PatternDocument,
  evaluated: EvaluatedDocument,
  options: PdfExportOptions,
) {
  const { runLazyPdfExport } = await import('./pdfExportLoader');
  return runLazyPdfExport(document, evaluated, options);
}

export function selectInLassoDoc(
  document: PatternDocument,
  evaluated: EvaluatedDocument,
  path: LassoPath,
): LassoSelection {
  try {
    return selectInLasso(document, evaluated, path);
  } catch (error: unknown) {
    if (error instanceof NotImplementedError) {
      return selectInLassoWorkaround(document, evaluated, path);
    }
    throw error;
  }
}

export function buildAssistContextDoc(
  document: PatternDocument,
  evaluated: EvaluatedDocument,
  selection: LassoSelection,
  request: string,
  clarifications: AssistContext['clarifications'],
): AssistContext {
  try {
    return buildAssistContext(document, evaluated, selection, request, clarifications);
  } catch (error: unknown) {
    if (error instanceof NotImplementedError) {
      return buildAssistContextWorkaround(document, evaluated, selection, request, clarifications);
    }
    throw error;
  }
}

export function validateAssistCommandDoc(
  document: PatternDocument,
  evaluated: EvaluatedDocument,
  command: AssistCommand,
  targetIds: readonly Id[],
): Result<AssistCommand, AssistRejection> {
  try {
    return validateAssistCommand(document, evaluated, command, targetIds);
  } catch (error: unknown) {
    if (error instanceof NotImplementedError) {
      return validateAssistCommandWorkaround(document, evaluated, command, targetIds);
    }
    throw error;
  }
}

export function buildAssistPreviewDoc(
  document: PatternDocument,
  evaluated: EvaluatedDocument,
  commands: readonly AssistCommand[],
): Result<AssistPreview, AssistRejection> {
  try {
    return buildAssistPreview(document, evaluated, commands);
  } catch (error: unknown) {
    if (error instanceof NotImplementedError) {
      return buildAssistPreviewWorkaround(document, evaluated, commands);
    }
    throw error;
  }
}

export async function describeAssistRequestDoc(context: AssistContext): Promise<string> {
  try {
    const mod = await import('../ai/assistClient');
    return mod.describeAssistRequest(context);
  } catch (error: unknown) {
    if (error instanceof NotImplementedError) {
      return describeAssistRequestWorkaround(context);
    }
    throw error;
  }
}

export function createLazyClaudeAssistClient(apiKey: string): AssistClient {
  return {
    async ask(context, signal) {
      try {
        const mod = await import('../ai/assistClient');
        const real = mod.createClaudeAssistClient({ apiKey });
        return await real.ask(context, signal);
      } catch (error: unknown) {
        if (error instanceof NotImplementedError) {
          return {
            ok: false,
            error: {
              code: 'network',
              message: '자연어 수정 클라이언트 모듈이 아직 준비되지 않았습니다.',
            },
          };
        }
        return {
          ok: false,
          error: {
            code: 'network',
            message: '모델 호출 중 오류가 발생했습니다. 네트워크와 API 키를 확인하세요.',
          },
        };
      }
    },
  };
}
