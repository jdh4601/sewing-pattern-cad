import type { PatternDocument } from '../../model/document';
import { createSquareDocument } from '../../model/samples';
import {
  evaluatePatternDocument,
  resetPointOffsetDoc,
  setPointAxisLockDoc,
  setPointCoordinateDoc,
} from '../coreAdapter';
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
    dragGhostEvaluated: null,
    focusedVariableId: null,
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
    case 'BEGIN_DRAG_PREVIEW':
      return { ...state, dragGhostEvaluated: state.evaluated };
    case 'PREVIEW_DOCUMENT': {
      const evaluated = evaluatePatternDocument(action.document);
      return {
        ...state,
        document: action.document,
        evaluated,
        lastValidEvaluated: evaluated.errors.length === 0 ? evaluated : state.lastValidEvaluated,
      };
    }
    case 'COMMIT_DRAG_DOCUMENT':
      return {
        ...withUpdatedDocument(state, action.document),
        dragGhostEvaluated: null,
      };
    case 'CANCEL_DRAG': {
      const evaluated = evaluatePatternDocument(action.document);
      return {
        ...state,
        document: action.document,
        evaluated,
        dragGhostEvaluated: null,
      };
    }
    case 'UPDATE_POINT_COORD':
      return withUpdatedDocument(
        state,
        setPointCoordinateDoc(state.document, action.pointId, action.axis, action.coordinate),
      );
    case 'RESET_POINT_OFFSET':
      return withUpdatedDocument(
        state,
        resetPointOffsetDoc(state.document, action.pointId, action.axis),
      );
    case 'TOGGLE_AXIS_LOCK':
      return withUpdatedDocument(
        state,
        setPointAxisLockDoc(state.document, action.pointId, action.axis, action.locked),
      );
    case 'JUMP_TO_ERROR': {
      const { field } = action;
      if (field.kind === 'variable') {
        return { ...state, focusedVariableId: field.id };
      }
      if (field.kind === 'point') {
        return { ...state, selection: { kind: 'point', id: field.id }, focusedVariableId: null };
      }
      if (field.kind === 'segment') {
        return { ...state, selection: { kind: 'segment', id: field.id }, focusedVariableId: null };
      }
      return { ...state, selection: { kind: 'piece', id: field.id }, activePieceId: field.id, focusedVariableId: null };
    }
  }
}
