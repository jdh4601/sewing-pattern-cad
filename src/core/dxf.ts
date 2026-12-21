import type { EvaluatedDocument, Id, PatternDocument, Result, GeometryError } from '../model/document';
import { NotImplementedError } from './notImplemented';

export interface DxfOptions {
  pieceIds: readonly Id[];
  /** Adds a 100 mm horizontal and vertical check line. */
  includeCheckLines: boolean;
}

/**
 * ASCII DXF in millimetres ($INSUNITS = 4). Outlines → closed POLYLINE (flag 1),
 * guides and centre lines → open. Piece placement is applied. Document Y grows
 * downward (like the screen); DXF Y grows upward, so output negates Y to keep the
 * drawing unmirrored.
 */
export function writeDxf(
  document: PatternDocument,
  evaluated: EvaluatedDocument,
  options: DxfOptions,
): Result<string, GeometryError> {
  void document;
  void evaluated;
  void options;
  throw new NotImplementedError('writeDxf');
}
