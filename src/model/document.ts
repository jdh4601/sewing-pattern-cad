/**
 * Shared document contract for sewing-pattern-cad.
 *
 * Owned by the integrator. Dev, UI and QA agents must not edit this file
 * directly: request a change in docs/contract-requests.md instead, because
 * every module and every saved `.pattern.json` depends on this shape.
 *
 * All lengths are millimetres. X grows right and Y grows down, matching the
 * screen; exporters convert. Point coordinates are piece-local; a piece's
 * placement only moves it on the sheet and never changes measurements.
 */

export const DOCUMENT_FORMAT = 'sewing-pattern-cad' as const;
export const DOCUMENT_VERSION = 2 as const;

export type Id = string;

export const DisplayUnit = { Millimetre: 'mm', Centimetre: 'cm' } as const;
export type DisplayUnit = (typeof DisplayUnit)[keyof typeof DisplayUnit];

/** A body measurement the user types in, e.g. 엉덩이둘레 = 960. */
export interface Dimension {
  id: Id;
  /** Identifier usable in formulas. Korean letters, ASCII letters, digits and _; must not start with a digit. */
  name: string;
  value: number;
  label?: string;
}

/** A derived value, e.g. 엉덩이선폭 = (엉덩이둘레 + 전체여유량) / 4. */
export interface Variable {
  id: Id;
  name: string;
  expression: string;
  label?: string;
}

/** A coordinate the user places directly. */
export interface FreeCoordinate {
  kind: 'free';
  value: number;
}

/**
 * A coordinate driven by a formula. Dragging changes only `offset`;
 * the final value is evaluate(expression) + offset.
 */
export interface FormulaCoordinate {
  kind: 'formula';
  expression: string;
  offset: number;
  locked: boolean;
}

export type Coordinate = FreeCoordinate | FormulaCoordinate;

export interface PatternPoint {
  id: Id;
  pieceId: Id;
  label?: string;
  x: Coordinate;
  y: Coordinate;
}

export const SegmentKind = { Line: 'line', Spline: 'spline' } as const;
export type SegmentKind = (typeof SegmentKind)[keyof typeof SegmentKind];

export const SegmentRole = {
  Outline: 'outline',
  Centerline: 'centerline',
  Guide: 'guide',
} as const;
export type SegmentRole = (typeof SegmentRole)[keyof typeof SegmentRole];

/**
 * A line or interpolating curve through points referenced by id.
 * Connected segments share point ids instead of copying coordinates.
 * A line has exactly 2 points; a spline has 2 or more (2 points render as a line).
 */
export interface Segment {
  id: Id;
  pieceId: Id;
  kind: SegmentKind;
  role: SegmentRole;
  pointIds: Id[];
}

/** One step of a piece outline: a segment walked forwards or backwards. */
export interface OutlineStep {
  segmentId: Id;
  reversed: boolean;
}

export interface Placement {
  x: number;
  y: number;
}

export interface Piece {
  id: Id;
  name: string;
  /** Ordered outline steps; a valid piece forms one closed, non-self-intersecting loop. */
  outline: OutlineStep[];
  placement: Placement;
  /** Segment marked as the centre line (fold or grain reference). */
  centerlineSegmentId?: Id;
}

export interface DocumentMeta {
  title: string;
  /** Shown on exports, e.g. "연습용". */
  practiceOnly: boolean;
  seamAllowanceIncluded: boolean;
}

export interface PatternDocument {
  format: typeof DOCUMENT_FORMAT;
  version: typeof DOCUMENT_VERSION;
  displayUnit: DisplayUnit;
  meta: DocumentMeta;
  dimensions: Dimension[];
  variables: Variable[];
  points: PatternPoint[];
  segments: Segment[];
  pieces: Piece[];
  /**
   * Area-select notes (PRD R16). Optional in the type so code that builds documents by hand keeps
   * compiling; every loaded or saved version 2 file has it (loading migrates version 1 to `[]`).
   */
  annotations?: Annotation[];
}

/* ---------- Area-select notes (PRD §7) ---------- */

export const AnnotationStatus = { Open: 'open', Resolved: 'resolved' } as const;
export type AnnotationStatus = (typeof AnnotationStatus)[keyof typeof AnnotationStatus];

/** A yellow circle drawn on the sheet plus the request typed into its bubble. */
export interface Annotation {
  id: Id;
  /** Closed freehand path in sheet mm (placement applied), as drawn. */
  path: Vec2[];
  /** The user's request, verbatim. */
  text: string;
  /** ISO 8601 timestamp. */
  createdAt: string;
  status: AnnotationStatus;
  /** Element ids that were inside the circle when the note was made. */
  targetIds: Id[];
}

/* ---------- Evaluation results (computed, never saved) ---------- */

export const FormulaErrorCode = {
  Syntax: 'syntax',
  UnknownName: 'unknown-name',
  Cycle: 'cycle',
  DivisionByZero: 'division-by-zero',
  NonFinite: 'non-finite',
} as const;
export type FormulaErrorCode = (typeof FormulaErrorCode)[keyof typeof FormulaErrorCode];

export interface FormulaError {
  code: FormulaErrorCode;
  message: string;
  /** 0-based character index in the source, when known. */
  position?: number;
  /** Offending identifier for unknown-name and cycle errors. */
  name?: string;
}

export type Result<T, E = FormulaError> = { ok: true; value: T } | { ok: false; error: E };

/** Where in the document an error lives, so the UI can jump to it. */
export type FieldRef =
  | { kind: 'variable'; id: Id }
  | { kind: 'point'; id: Id; axis: 'x' | 'y' }
  | { kind: 'segment'; id: Id }
  | { kind: 'piece'; id: Id };

export interface DocumentError {
  field: FieldRef;
  error: FormulaError | GeometryError;
}

export const GeometryErrorCode = {
  DuplicatePoint: 'duplicate-point',
  OpenOutline: 'open-outline',
  SelfIntersection: 'self-intersection',
  MissingReference: 'missing-reference',
} as const;
export type GeometryErrorCode = (typeof GeometryErrorCode)[keyof typeof GeometryErrorCode];

export interface GeometryError {
  code: GeometryErrorCode;
  message: string;
  /** Piece-local location to highlight, when known. */
  at?: Vec2;
}

export interface Vec2 {
  x: number;
  y: number;
}

export interface ResolvedAxis {
  /** Value of the formula, or the free value. */
  base: number;
  /** Manual correction; always 0 for free coordinates. */
  offset: number;
  /** base + offset. */
  value: number;
}

export interface ResolvedPoint {
  id: Id;
  x: ResolvedAxis;
  y: ResolvedAxis;
}

export interface EvaluatedDocument {
  /** Dimension and variable values by name. */
  scope: ReadonlyMap<string, number>;
  points: ReadonlyMap<Id, ResolvedPoint>;
  errors: DocumentError[];
}

/** Cubic Bézier piece of an interpolating spline. */
export interface CubicBezier {
  p0: Vec2;
  c1: Vec2;
  c2: Vec2;
  p3: Vec2;
}
