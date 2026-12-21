import type {
  Coordinate,
  Dimension,
  EvaluatedDocument,
  FieldRef,
  Id,
  PatternDocument,
  Variable,
  Vec2,
} from '../../model/document';
import type { Viewport } from '../viewport';

export const ToolKind = {
  Select: 'select',
  Point: 'point',
  Line: 'line',
  Spline: 'spline',
  MovePiece: 'move-piece',
  Measure: 'measure',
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

export interface EditorState {
  document: PatternDocument;
  evaluated: EvaluatedDocument;
  /** Last error-free evaluated geometry, shown dimmed when formula errors occur (PLAN §4). */
  lastValidEvaluated: EvaluatedDocument;
  /** Snapshot evaluated before drag began, shown as dashed previous outline while dragging. */
  dragGhostEvaluated: EvaluatedDocument | null;
  focusedVariableId: Id | null;
  selection: Selection;
  activePieceId: Id | null;
  viewport: Viewport;
  tool: ToolKind;
  pointerDoc: Vec2 | null;
  showGuides: boolean;
  saveStatus: SaveStatus;
}

export type EditorAction =
  | { type: 'LOAD_DOCUMENT'; document: PatternDocument }
  | { type: 'SELECT'; selection: Selection }
  | { type: 'SET_ACTIVE_PIECE'; pieceId: Id | null }
  | { type: 'SET_VIEWPORT'; viewport: Viewport }
  | { type: 'SET_TOOL'; tool: ToolKind }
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
  | { type: 'JUMP_TO_ERROR'; field: FieldRef };
