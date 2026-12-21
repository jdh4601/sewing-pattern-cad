import type {
  EvaluatedDocument,
  Id,
  PatternDocument,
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
  | { type: 'TOGGLE_GUIDES' };
