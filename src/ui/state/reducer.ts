import type { PatternDocument } from '../../model/document';
import { createSquareDocument } from '../../model/samples';
import { evaluatePatternDocument } from '../coreAdapter';
import { DEFAULT_VIEWPORT } from '../viewport';
import type { EditorAction, EditorState } from './types';
import { SaveStatus, ToolKind } from './types';

export function createInitialState(initialDoc?: PatternDocument): EditorState {
  const document = initialDoc ?? createSquareDocument();
  const evaluated = evaluatePatternDocument(document);
  return {
    document,
    evaluated,
    lastValidEvaluated: evaluated,
    selection: { kind: 'none' },
    activePieceId: document.pieces[0]?.id ?? null,
    viewport: DEFAULT_VIEWPORT,
    tool: ToolKind.Select,
    pointerDoc: null,
    showGuides: true,
    saveStatus: SaveStatus.Saved,
  };
}

export function editorReducer(state: EditorState, action: EditorAction): EditorState {
  switch (action.type) {
    case 'LOAD_DOCUMENT': {
      const evaluated = evaluatePatternDocument(action.document);
      return {
        ...state,
        document: action.document,
        evaluated,
        lastValidEvaluated: evaluated.errors.length === 0 ? evaluated : state.lastValidEvaluated,
        selection: { kind: 'none' },
        activePieceId: action.document.pieces[0]?.id ?? null,
        saveStatus: SaveStatus.Saved,
      };
    }
    case 'SELECT':
      return { ...state, selection: action.selection };
    case 'SET_ACTIVE_PIECE':
      return { ...state, activePieceId: action.pieceId };
    case 'SET_VIEWPORT':
      return { ...state, viewport: action.viewport };
    case 'SET_TOOL':
      return { ...state, tool: action.tool };
    case 'SET_POINTER':
      return { ...state, pointerDoc: action.point };
    case 'TOGGLE_GUIDES':
      return { ...state, showGuides: !state.showGuides };
  }
}
