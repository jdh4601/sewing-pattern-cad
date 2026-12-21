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

function withUpdatedDocument(state: EditorState, document: PatternDocument): EditorState {
  const evaluated = evaluatePatternDocument(document);
  return {
    ...state,
    document,
    evaluated,
    lastValidEvaluated: evaluated.errors.length === 0 ? evaluated : state.lastValidEvaluated,
    saveStatus: SaveStatus.Unsaved,
  };
}

let idCounter = 1;
function nextUiId(prefix: string): string {
  idCounter += 1;
  return `${prefix}-${Date.now().toString(36)}-${idCounter}`;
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
    case 'UPDATE_DIMENSION':
      return withUpdatedDocument(state, {
        ...state.document,
        dimensions: state.document.dimensions.map((d) =>
          d.id === action.id ? { ...d, ...action.patch } : d,
        ),
      });
    case 'ADD_DIMENSION':
      return withUpdatedDocument(state, {
        ...state.document,
        dimensions: [
          ...state.document.dimensions,
          { id: nextUiId('dim'), name: action.name, value: action.value },
        ],
      });
    case 'REMOVE_DIMENSION':
      return withUpdatedDocument(state, {
        ...state.document,
        dimensions: state.document.dimensions.filter((d) => d.id !== action.id),
      });
    case 'UPDATE_VARIABLE':
      return withUpdatedDocument(state, {
        ...state.document,
        variables: state.document.variables.map((v) =>
          v.id === action.id ? { ...v, ...action.patch } : v,
        ),
      });
    case 'ADD_VARIABLE':
      return withUpdatedDocument(state, {
        ...state.document,
        variables: [
          ...state.document.variables,
          { id: nextUiId('var'), name: action.name, expression: action.expression },
        ],
      });
    case 'REMOVE_VARIABLE':
      return withUpdatedDocument(state, {
        ...state.document,
        variables: state.document.variables.filter((v) => v.id !== action.id),
      });
  }
}
