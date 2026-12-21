import type {
  Annotation,
  Coordinate,
  Dimension,
  DocumentError,
  EvaluatedDocument,
  FieldRef,
  Id,
  PatternDocument,
  SegmentRole,
  Variable,
  Vec2,
} from '../../model/document';
import type {
  AssistPreview,
  DocumentHistory,
  LassoPath,
  LassoSelection,
  SnapTarget,
} from '../coreAdapter';
import type { Viewport } from '../viewport';

export interface EditorNotice {
  kind: 'info' | 'error';
  message: string;
}

export type ConnectMode = 'connect' | 'align';

export interface SnapSettings {
  endpoint: boolean;
  midpoint: boolean;
  grid: boolean;
  gridStepMm: number;
}

export const ToolKind = {
  Select: 'select',
  Point: 'point',
  Line: 'line',
  Spline: 'spline',
  MovePiece: 'move-piece',
  Measure: 'measure',
  Lasso: 'lasso',
} as const;
export type ToolKind = (typeof ToolKind)[keyof typeof ToolKind];

export type Selection =
  | { kind: 'none' }
  | { kind: 'point'; id: Id }
  | { kind: 'segment'; id: Id }
  | { kind: 'piece'; id: Id };

export const SaveStatus = {
  Saved: 'saved',
  Unsaved: 'unsaved',
  Error: 'error',
} as const;
export type SaveStatus = (typeof SaveStatus)[keyof typeof SaveStatus];

export interface ActiveLassoState {
  path: LassoPath;
  selection: LassoSelection;
  /** Initial request text (populated when rerunning a saved note). */
  initialText?: string;
}

export interface EditorState {
  document: PatternDocument;
  evaluated: EvaluatedDocument;
  /** Last error-free evaluated geometry, shown dimmed when formula errors occur (PLAN §4). */
  lastValidEvaluated: EvaluatedDocument;
  /** Snapshot evaluated before drag began, shown as dashed previous outline while dragging. */
  dragGhostEvaluated: EvaluatedDocument | null;
  /** Document reference matching the last saved/loaded revision, used to compute dirty state. */
  savedDocument: PatternDocument | null;
  history: DocumentHistory;
  notice: EditorNotice | null;
  pieceErrors: DocumentError[];
  lastModifiedPieceId: Id | null;
  compareSegments: [Id | null, Id | null];
  focusedVariableId: Id | null;
  selection: Selection;
  activePieceId: Id | null;
  viewport: Viewport;
  /** Incremented whenever a document is opened/loaded so Board fits all pieces to its real dimensions. */
  fitRequestId: number;
  tool: ToolKind;
  snapSettings: SnapSettings;
  connectMode: ConnectMode;
  activeSnap: SnapTarget | null;
  /** Point IDs accumulated while drawing a line or spline. */
  draftPointIds: Id[];
  /** Active area-select lasso and its candidate selection. */
  activeLasso: ActiveLassoState | null;
  /** Preview of proposed natural-language assist changes before user clicks 적용. */
  assistPreview: AssistPreview | null;
  assistPreviewEvaluated: EvaluatedDocument | null;
  pointerDoc: Vec2 | null;
  showGuides: boolean;
  saveStatus: SaveStatus;
}

export type EditorAction =
  | { type: 'LOAD_DOCUMENT'; document: PatternDocument }
  | { type: 'NEW_BLANK_DOCUMENT' }
  | { type: 'SELECT'; selection: Selection }
  | { type: 'SET_ACTIVE_PIECE'; pieceId: Id | null }
  | { type: 'SET_VIEWPORT'; viewport: Viewport }
  | { type: 'REQUEST_FIT' }
  | { type: 'SET_TOOL'; tool: ToolKind }
  | { type: 'UPDATE_SNAP_SETTINGS'; patch: Partial<SnapSettings> }
  | { type: 'SET_CONNECT_MODE'; mode: ConnectMode }
  | { type: 'SET_ACTIVE_SNAP'; snap: SnapTarget | null }
  | { type: 'PLACE_NUMERIC_POINT'; xMm: number; yMm: number }
  | { type: 'DRAFT_ADD_POINT'; docPoint: Vec2; existingPointId?: Id }
  | { type: 'FINISH_DRAFT_SEGMENT' }
  | { type: 'CANCEL_DRAFT_SEGMENT' }
  | { type: 'SET_POINTER'; point: Vec2 | null }
  | { type: 'TOGGLE_GUIDES' }
  | { type: 'UPDATE_DIMENSION'; id: Id; patch: Partial<Pick<Dimension, 'name' | 'value'>> }
  | { type: 'ADD_DIMENSION'; name: string; value: number }
  | { type: 'REMOVE_DIMENSION'; id: Id }
  | { type: 'UPDATE_VARIABLE'; id: Id; patch: Partial<Pick<Variable, 'name' | 'expression'>> }
  | { type: 'ADD_VARIABLE'; name: string; expression: string }
  | { type: 'REMOVE_VARIABLE'; id: Id }
  | { type: 'BEGIN_DRAG_PREVIEW' }
  | { type: 'PREVIEW_DOCUMENT'; document: PatternDocument }
  | { type: 'COMMIT_DRAG_DOCUMENT'; document: PatternDocument }
  | { type: 'CANCEL_DRAG'; document: PatternDocument }
  | { type: 'UPDATE_POINT_COORD'; pointId: Id; axis: 'x' | 'y'; coordinate: Coordinate }
  | { type: 'RESET_POINT_OFFSET'; pointId: Id; axis: 'x' | 'y' }
  | { type: 'TOGGLE_AXIS_LOCK'; pointId: Id; axis: 'x' | 'y'; locked: boolean }
  | { type: 'NUDGE_SELECTED_POINT'; delta: Vec2 }
  | { type: 'DELETE_POINT'; pointId: Id }
  | { type: 'DELETE_SEGMENT'; segmentId: Id }
  | { type: 'UNDO' }
  | { type: 'REDO' }
  | { type: 'ESCAPE' }
  | { type: 'CLEAR_NOTICE' }
  | { type: 'SET_NOTICE'; notice: EditorNotice }
  | { type: 'SET_SAVE_STATUS'; status: SaveStatus; message?: string }
  | { type: 'JUMP_TO_ERROR'; field: FieldRef }
  | { type: 'JUMP_TO_GEOMETRY_ERROR'; error: DocumentError }
  | { type: 'RENAME_PIECE'; pieceId: Id; name: string }
  | { type: 'MOVE_PIECE'; pieceId: Id; placement: Vec2 }
  | { type: 'SET_CENTERLINE'; pieceId: Id; segmentId: Id | undefined }
  | { type: 'UPDATE_SEGMENT_ROLE'; segmentId: Id; role: SegmentRole }
  | { type: 'TOGGLE_DISPLAY_UNIT' }
  | { type: 'DUPLICATE_DOCUMENT' }
  | { type: 'SET_COMPARE_SEGMENTS'; segmentIds: [Id | null, Id | null] }
  | { type: 'PICK_COMPARE_SEGMENT'; segmentId: Id }
  | { type: 'SET_LASSO_SESSION'; path: LassoPath; selection: LassoSelection; initialText?: string }
  | { type: 'CLEAR_LASSO_SESSION' }
  | { type: 'SET_ASSIST_PREVIEW'; preview: AssistPreview | null }
  | { type: 'APPLY_ASSIST_DOCUMENT'; document: PatternDocument }
  | { type: 'ADD_ANNOTATION'; annotation: Annotation }
  | { type: 'TOGGLE_ANNOTATION_STATUS'; annotationId: Id }
  | { type: 'REMOVE_ANNOTATION'; annotationId: Id }
  | { type: 'JUMP_TO_ANNOTATION'; annotation: Annotation };
