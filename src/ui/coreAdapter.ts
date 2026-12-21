import type { DxfOptions } from '../core/dxf';
import { writeDxf as coreWriteDxf } from '../core/dxf';
import { evaluateDocument as coreEvaluateDocument } from '../core/evaluate';
import { flattenCurves as coreFlattenCurves } from '../core/flatten';
import { curveLength as coreCurveLength } from '../core/length';
import { NotImplementedError } from '../core/notImplemented';
import {
  bezierPoint as coreBezierPoint,
  interpolateSpline as coreInterpolateSpline,
} from '../core/spline';
import type {
  Coordinate,
  CubicBezier,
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
import { writeDxfWorkaround } from './workarounds/dxfWorkaround';
import { evaluateDocumentWorkaround } from './workarounds/evaluateWorkaround';
import type { ExportReadiness, PdfExportOptions } from './workarounds/exportWorkaround';
import { checkExportReadinessWorkaround, writePdfWorkaround } from './workarounds/exportWorkaround';
import type { FileError, RecoverySnapshot, RecoveryStorage } from './workarounds/fileWorkaround';
import {
  createBrowserRecoveryStorage,
  parseDocumentWorkaround,
  serializeDocumentWorkaround,
} from './workarounds/fileWorkaround';
import type { DocumentHistory } from './workarounds/historyWorkaround';
import {
  beginHistoryTransaction,
  commitHistoryTransaction,
  createHistory,
  deletePointWorkaround,
  deleteSegmentWorkaround,
  pushHistory,
  redoHistory,
  undoHistory,
} from './workarounds/historyWorkaround';
import type { SegmentComparison } from './workarounds/pieceWorkaround';
import {
  compareSegmentsWorkaround,
  duplicateDocumentWorkaround,
  formatDisplayLength,
  validateDocumentPiecesWorkaround,
} from './workarounds/pieceWorkaround';
import {
  movePointWorkaround,
  resetOffsetWorkaround,
  setAxisLockWorkaround,
  setPointCoordinateWorkaround,
} from './workarounds/pointWorkaround';
import type { SnapOptions, SnapTarget } from './workarounds/snapWorkaround';
import { findSnapTargetWorkaround } from './workarounds/snapWorkaround';
import {
  bezierPointWorkaround,
  curveLengthWorkaround,
  flattenCurvesWorkaround,
  interpolateSplineWorkaround,
} from './workarounds/splineWorkaround';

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

export function interpolateSplineDoc(
  points: readonly Vec2[],
): Result<CubicBezier[], GeometryError> {
  try {
    return coreInterpolateSpline(points);
  } catch (error: unknown) {
    if (error instanceof NotImplementedError) {
      return interpolateSplineWorkaround(points);
    }
    throw error;
  }
}

export function bezierPointDoc(curve: CubicBezier, t: number): Vec2 {
  try {
    return coreBezierPoint(curve, t);
  } catch (error: unknown) {
    if (error instanceof NotImplementedError) {
      return bezierPointWorkaround(curve, t);
    }
    throw error;
  }
}

export function curveLengthDoc(curves: readonly CubicBezier[], toleranceMm = 0.001): number {
  try {
    return coreCurveLength(curves, toleranceMm);
  } catch (error: unknown) {
    if (error instanceof NotImplementedError) {
      return curveLengthWorkaround(curves);
    }
    throw error;
  }
}

export function flattenCurvesDoc(curves: readonly CubicBezier[], maxDeviationMm = 0.1): Vec2[] {
  try {
    return coreFlattenCurves(curves, maxDeviationMm);
  } catch (error: unknown) {
    if (error instanceof NotImplementedError) {
      return flattenCurvesWorkaround(curves, maxDeviationMm);
    }
    throw error;
  }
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
  const pts: Vec2[] = [];
  for (const id of segment.pointIds) {
    const resolved = evaluated.points.get(id);
    if (!resolved) return null;
    pts.push({ x: resolved.x.value, y: resolved.y.value });
  }
  if (pts.length < 2) return null;

  if (segment.kind === SegmentKind.Line) {
    const p0 = pts[0]!;
    const p1 = pts[1]!;
    return {
      lengthMm: Math.hypot(p1.x - p0.x, p1.y - p0.y),
      flattenedCount: 1,
    };
  }

  const spline = interpolateSplineDoc(pts);
  if (!spline.ok) {
    return { lengthMm: 0, flattenedCount: 0, error: spline.error };
  }
  const flat = flattenCurvesDoc(spline.value, 0.1);
  return {
    lengthMm: curveLengthDoc(spline.value, 0.001),
    flattenedCount: Math.max(0, flat.length - 1),
  };
}

export function writeDxfDoc(
  document: PatternDocument,
  evaluated: EvaluatedDocument,
  options: DxfOptions,
): Result<string, GeometryError> {
  try {
    return coreWriteDxf(document, evaluated, options);
  } catch (error: unknown) {
    if (error instanceof NotImplementedError) {
      return writeDxfWorkaround(document, evaluated, options);
    }
    throw error;
  }
}

export type {
  DocumentHistory,
  ExportReadiness,
  FileError,
  PdfExportOptions,
  RecoverySnapshot,
  RecoveryStorage,
  SegmentComparison,
  SnapOptions,
  SnapTarget,
};
export {
  beginHistoryTransaction,
  commitHistoryTransaction,
  createBrowserRecoveryStorage,
  createHistory,
  formatDisplayLength,
  pushHistory,
  redoHistory,
  undoHistory,
};

export function serializeDocumentDoc(document: PatternDocument): string {
  return serializeDocumentWorkaround(document);
}

export function parseDocumentDoc(raw: string): Result<PatternDocument, FileError> {
  return parseDocumentWorkaround(raw);
}

export function validateDocumentPiecesDoc(
  document: PatternDocument,
  evaluated: EvaluatedDocument,
): DocumentError[] {
  return validateDocumentPiecesWorkaround(document, evaluated);
}

export function duplicateDocumentDoc(document: PatternDocument): PatternDocument {
  return duplicateDocumentWorkaround(document);
}

export function compareSegmentsDoc(
  document: PatternDocument,
  evaluated: EvaluatedDocument,
  segAId: Id,
  segBId: Id,
): SegmentComparison | null {
  return compareSegmentsWorkaround(document, evaluated, segAId, segBId);
}

export function deletePointDoc(
  document: PatternDocument,
  pointId: Id,
): Result<PatternDocument, GeometryError> {
  return deletePointWorkaround(document, pointId);
}

export function deleteSegmentDoc(document: PatternDocument, segmentId: Id): PatternDocument {
  return deleteSegmentWorkaround(document, segmentId);
}

export function findSnapTargetDoc(
  document: PatternDocument,
  evaluated: EvaluatedDocument,
  cursorDoc: Vec2,
  options: SnapOptions,
): SnapTarget | null {
  return findSnapTargetWorkaround(document, evaluated, cursorDoc, options);
}

export function checkExportReadinessDoc(
  document: PatternDocument,
  evaluated: EvaluatedDocument,
  pieceErrors: readonly DocumentError[],
  pieceIds: readonly Id[],
): ExportReadiness {
  return checkExportReadinessWorkaround(document, evaluated, pieceErrors, pieceIds);
}

export function writePdfDoc(
  document: PatternDocument,
  evaluated: EvaluatedDocument,
  options: PdfExportOptions,
): Promise<Result<Uint8Array, GeometryError>> {
  return writePdfWorkaround(document, evaluated, options);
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
