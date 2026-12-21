import type { PatternDocument, PatternPoint, Segment, Vec2 } from '../../model/document';
import {
  AnnotationStatus,
  DOCUMENT_FORMAT,
  DOCUMENT_VERSION,
  SegmentKind,
  SegmentRole,
} from '../../model/document';
import { createSquareDocument } from '../../model/samples';
import {
  beginTransaction,
  cancelTransaction,
  commitTransaction,
  createHistory,
  deletePointDoc,
  deleteSegmentDoc,
  doCommand,
  duplicateDocumentDoc,
  evaluatePatternDocument,
  movePointDoc,
  redo,
  resetPointOffsetDoc,
  setPointAxisLockDoc,
  setPointCoordinateDoc,
  undo,
  validateDocumentPiecesDoc,
} from '../coreAdapter';
import { computeDocumentBounds, DEFAULT_VIEWPORT, fitBoundsInViewport } from '../viewport';
import { computeLassoBounds } from '../lasso';
import type { EditorAction, EditorState } from './types';
import { SaveStatus, ToolKind } from './types';

export function createBlankDocument(): PatternDocument {
  return {
    format: DOCUMENT_FORMAT,
    version: DOCUMENT_VERSION,
    displayUnit: 'mm',
    meta: { title: '새 빈 도면', practiceOnly: false, seamAllowanceIncluded: false },
    dimensions: [],
    variables: [],
    points: [],
    segments: [],
    pieces: [{ id: 'piece-1', name: '조각 1', outline: [], placement: { x: 0, y: 0 } }],
  };
}

export function createInitialState(initialDoc?: PatternDocument): EditorState {
  const document = initialDoc ?? createSquareDocument();
  const evaluated = evaluatePatternDocument(document);
  const pieceErrors = validateDocumentPiecesDoc(document, evaluated);
  return {
    document,
    evaluated,
    lastValidEvaluated: evaluated,
    dragGhostEvaluated: null,
    savedDocument: document,
    history: createHistory(document),
    notice: null,
    pieceErrors,
    lastModifiedPieceId: null,
    compareSegments: [null, null],
    focusedVariableId: null,
    selection: { kind: 'none' },
    activePieceId: document.pieces[0]?.id ?? null,
    viewport: DEFAULT_VIEWPORT,
    fitRequestId: 1,
    tool: ToolKind.Select,
    snapSettings: { endpoint: true, midpoint: true, grid: true, gridStepMm: 10 },
    connectMode: 'connect',
    activeSnap: null,
    draftPointIds: [],
    activeLasso: null,
    assistPreview: null,
    assistPreviewEvaluated: null,
    pointerDoc: null,
    showGuides: true,
    saveStatus: SaveStatus.Saved,
  };
}

function saveStatusFor(
  document: PatternDocument,
  savedDocument: PatternDocument | null,
): SaveStatus {
  return document === savedDocument ? SaveStatus.Saved : SaveStatus.Unsaved;
}

function withUpdatedDocument(
  state: EditorState,
  document: PatternDocument,
  recordHistory = true,
  modifiedPieceId: string | null = state.lastModifiedPieceId,
): EditorState {
  if (document === state.document) return state;
  const evaluated = evaluatePatternDocument(document);
  const pieceErrors = validateDocumentPiecesDoc(document, evaluated);
  const nextHistory = recordHistory ? doCommand(state.history, document) : state.history;
  return {
    ...state,
    document,
    evaluated,
    pieceErrors,
    lastValidEvaluated: evaluated.errors.length === 0 ? evaluated : state.lastValidEvaluated,
    lastModifiedPieceId: modifiedPieceId,
    history: nextHistory,
    notice: null,
    saveStatus: saveStatusFor(document, state.savedDocument),
  };
}

let idCounter = 1;
function nextUiId(prefix: string): string {
  idCounter += 1;
  return `${prefix}-${Date.now().toString(36)}-${idCounter}`;
}

function addPointToActivePiece(
  state: EditorState,
  docPoint: Vec2,
  existingPointId?: string,
): { nextDoc: PatternDocument; pointId: string; pieceId: string } {
  const piece =
    state.document.pieces.find((p) => p.id === state.activePieceId) ?? state.document.pieces[0];
  const pieceId = piece?.id ?? 'piece-1';
  const placement = piece?.placement ?? { x: 0, y: 0 };

  if (existingPointId && state.connectMode === 'connect') {
    const found = state.document.points.find((p) => p.id === existingPointId);
    if (found) {
      return { nextDoc: state.document, pointId: found.id, pieceId: found.pieceId };
    }
  }

  const pointId = nextUiId('pt');
  const newPoint: PatternPoint = {
    id: pointId,
    pieceId,
    label: `점 ${state.document.points.length + 1}`,
    x: { kind: 'free', value: Math.round((docPoint.x - placement.x) * 1000) / 1000 },
    y: { kind: 'free', value: Math.round((docPoint.y - placement.y) * 1000) / 1000 },
  };
  const pieces =
    state.document.pieces.length > 0
      ? state.document.pieces
      : [{ id: pieceId, name: '조각 1', outline: [], placement: { x: 0, y: 0 } }];

  return {
    nextDoc: { ...state.document, pieces, points: [...state.document.points, newPoint] },
    pointId,
    pieceId,
  };
}

export function editorReducer(state: EditorState, action: EditorAction): EditorState {
  switch (action.type) {
    case 'LOAD_DOCUMENT': {
      const evaluated = evaluatePatternDocument(action.document);
      const bounds = computeDocumentBounds(action.document, evaluated);
      return {
        ...state,
        document: action.document,
        evaluated,
        pieceErrors: validateDocumentPiecesDoc(action.document, evaluated),
        lastValidEvaluated: evaluated.errors.length === 0 ? evaluated : state.lastValidEvaluated,
        lastModifiedPieceId: null,
        compareSegments: [null, null],
        savedDocument: action.document,
        history: createHistory(action.document),
        notice: null,
        selection: { kind: 'none' },
        activePieceId: action.document.pieces[0]?.id ?? null,
        viewport: fitBoundsInViewport(bounds, 760, 520),
        fitRequestId: state.fitRequestId + 1,
        draftPointIds: [],
        activeLasso: null,
        assistPreview: null,
        assistPreviewEvaluated: null,
        saveStatus: SaveStatus.Saved,
      };
    }
    case 'NEW_BLANK_DOCUMENT': {
      const blank = createBlankDocument();
      const evaluated = evaluatePatternDocument(blank);
      return {
        ...state,
        document: blank,
        evaluated,
        pieceErrors: [],
        lastValidEvaluated: evaluated,
        lastModifiedPieceId: null,
        compareSegments: [null, null],
        savedDocument: blank,
        history: createHistory(blank),
        notice: null,
        selection: { kind: 'none' },
        activePieceId: blank.pieces[0]?.id ?? null,
        viewport: DEFAULT_VIEWPORT,
        fitRequestId: state.fitRequestId + 1,
        draftPointIds: [],
        activeLasso: null,
        assistPreview: null,
        assistPreviewEvaluated: null,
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
      return { ...state, tool: action.tool, draftPointIds: [], activeSnap: null };
    case 'UPDATE_SNAP_SETTINGS':
      return { ...state, snapSettings: { ...state.snapSettings, ...action.patch } };
    case 'SET_CONNECT_MODE':
      return { ...state, connectMode: action.mode };
    case 'SET_ACTIVE_SNAP':
      return { ...state, activeSnap: action.snap };
    case 'PLACE_NUMERIC_POINT': {
      const { nextDoc, pointId } = addPointToActivePiece(state, {
        x: action.xMm,
        y: action.yMm,
      });
      if (state.tool === ToolKind.Line || state.tool === ToolKind.Spline) {
        const nextDraft = [...state.draftPointIds, pointId];
        if (state.tool === ToolKind.Line && nextDraft.length >= 2) {
          const pieceId = nextDoc.points.find((p) => p.id === pointId)?.pieceId ?? 'piece-1';
          const seg: Segment = {
            id: nextUiId('seg'),
            pieceId,
            kind: SegmentKind.Line,
            role: SegmentRole.Outline,
            pointIds: [nextDraft[0]!, nextDraft[1]!],
          };
          return {
            ...withUpdatedDocument(state, { ...nextDoc, segments: [...nextDoc.segments, seg] }),
            draftPointIds: [],
            selection: { kind: 'segment', id: seg.id },
          };
        }
        return {
          ...withUpdatedDocument(state, nextDoc),
          draftPointIds: nextDraft,
          selection: { kind: 'point', id: pointId },
        };
      }
      return {
        ...withUpdatedDocument(state, nextDoc),
        selection: { kind: 'point', id: pointId },
      };
    }
    case 'DRAFT_ADD_POINT': {
      const { nextDoc, pointId, pieceId } = addPointToActivePiece(
        state,
        action.docPoint,
        action.existingPointId,
      );
      if (state.tool === ToolKind.Point) {
        return {
          ...withUpdatedDocument(state, nextDoc),
          selection: { kind: 'point', id: pointId },
        };
      }
      const nextDraft = [...state.draftPointIds, pointId];
      if (state.tool === ToolKind.Line && nextDraft.length >= 2) {
        const seg: Segment = {
          id: nextUiId('seg'),
          pieceId,
          kind: SegmentKind.Line,
          role: SegmentRole.Outline,
          pointIds: [nextDraft[0]!, nextDraft[1]!],
        };
        return {
          ...withUpdatedDocument(state, { ...nextDoc, segments: [...nextDoc.segments, seg] }),
          draftPointIds: [],
          selection: { kind: 'segment', id: seg.id },
        };
      }
      return {
        ...withUpdatedDocument(state, nextDoc),
        draftPointIds: nextDraft,
        selection: { kind: 'point', id: pointId },
      };
    }
    case 'FINISH_DRAFT_SEGMENT': {
      if (state.draftPointIds.length < 2) {
        return { ...state, draftPointIds: [] };
      }
      const firstPt = state.document.points.find((p) => p.id === state.draftPointIds[0]);
      const pieceId = firstPt?.pieceId ?? state.activePieceId ?? 'piece-1';
      const seg: Segment = {
        id: nextUiId('seg'),
        pieceId,
        kind: state.tool === ToolKind.Spline ? SegmentKind.Spline : SegmentKind.Line,
        role: SegmentRole.Outline,
        pointIds: [...state.draftPointIds],
      };
      return {
        ...withUpdatedDocument(state, {
          ...state.document,
          segments: [...state.document.segments, seg],
        }),
        draftPointIds: [],
        selection: { kind: 'segment', id: seg.id },
      };
    }
    case 'CANCEL_DRAFT_SEGMENT':
      return { ...state, draftPointIds: [] };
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
      return {
        ...state,
        dragGhostEvaluated: state.evaluated,
        history: beginTransaction(state.history),
      };
    case 'PREVIEW_DOCUMENT': {
      const evaluated = evaluatePatternDocument(action.document);
      const nextHistory = doCommand(state.history, action.document);
      return {
        ...state,
        document: action.document,
        evaluated,
        history: nextHistory,
        lastValidEvaluated: evaluated.errors.length === 0 ? evaluated : state.lastValidEvaluated,
      };
    }
    case 'COMMIT_DRAG_DOCUMENT': {
      const startDoc = state.history.transaction ?? state.document;
      if (action.document === startDoc) {
        const nextHistory = cancelTransaction(state.history);
        const restored = nextHistory.present;
        const evaluated =
          restored === state.document ? state.evaluated : evaluatePatternDocument(restored);
        return {
          ...state,
          document: restored,
          evaluated,
          pieceErrors:
            restored === state.document
              ? state.pieceErrors
              : validateDocumentPiecesDoc(restored, evaluated),
          history: nextHistory,
          dragGhostEvaluated: null,
        };
      }
      const withFinal = doCommand(state.history, action.document);
      const nextHistory = commitTransaction(withFinal);
      const selectedPointId = state.selection.kind === 'point' ? state.selection.id : null;
      const modifiedPiece = selectedPointId
        ? state.document.points.find((p) => p.id === selectedPointId)?.pieceId ??
          state.lastModifiedPieceId
        : state.lastModifiedPieceId;
      const evaluated = evaluatePatternDocument(action.document);
      const pieceErrors = validateDocumentPiecesDoc(action.document, evaluated);
      return {
        ...state,
        document: action.document,
        evaluated,
        pieceErrors,
        lastValidEvaluated: evaluated.errors.length === 0 ? evaluated : state.lastValidEvaluated,
        lastModifiedPieceId: modifiedPiece,
        history: nextHistory,
        notice: null,
        saveStatus: saveStatusFor(action.document, state.savedDocument),
        dragGhostEvaluated: null,
      };
    }
    case 'CANCEL_DRAG': {
      const nextHistory = cancelTransaction(state.history);
      const restored = nextHistory.present;
      const evaluated = evaluatePatternDocument(restored);
      return {
        ...state,
        document: restored,
        evaluated,
        pieceErrors: validateDocumentPiecesDoc(restored, evaluated),
        history: nextHistory,
        dragGhostEvaluated: null,
      };
    }
    case 'UPDATE_POINT_COORD': {
      const pieceId =
        state.document.points.find((p) => p.id === action.pointId)?.pieceId ?? state.lastModifiedPieceId;
      return withUpdatedDocument(
        state,
        setPointCoordinateDoc(state.document, action.pointId, action.axis, action.coordinate),
        true,
        pieceId,
      );
    }
    case 'RESET_POINT_OFFSET': {
      const pieceId =
        state.document.points.find((p) => p.id === action.pointId)?.pieceId ?? state.lastModifiedPieceId;
      return withUpdatedDocument(
        state,
        resetPointOffsetDoc(state.document, action.pointId, action.axis),
        true,
        pieceId,
      );
    }
    case 'TOGGLE_AXIS_LOCK':
      return withUpdatedDocument(
        state,
        setPointAxisLockDoc(state.document, action.pointId, action.axis, action.locked),
      );
    case 'NUDGE_SELECTED_POINT': {
      if (state.selection.kind !== 'point') return state;
      const selectedPointId = state.selection.id;
      const pieceId =
        state.document.points.find((p) => p.id === selectedPointId)?.pieceId ??
        state.lastModifiedPieceId;
      return withUpdatedDocument(
        state,
        movePointDoc(state.document, selectedPointId, action.delta),
        true,
        pieceId,
      );
    }
    case 'DELETE_POINT': {
      const result = deletePointDoc(state.document, action.pointId);
      if (!result.ok) {
        const detail =
          result.error.code === 'referenced-point' && result.error.segmentId
            ? `${result.error.message} (참조 선: ${result.error.segmentId})`
            : result.error.message;
        return {
          ...state,
          notice: { kind: 'error', message: detail },
        };
      }
      return {
        ...withUpdatedDocument(state, result.value),
        selection: { kind: 'none' },
      };
    }
    case 'DELETE_SEGMENT':
      return {
        ...withUpdatedDocument(state, deleteSegmentDoc(state.document, action.segmentId)),
        selection: { kind: 'none' },
      };
    case 'UNDO': {
      const nextHistory = undo(state.history);
      if (nextHistory === state.history) return state;
      const doc = nextHistory.present;
      const evaluated = evaluatePatternDocument(doc);
      const nextSaveStatus = saveStatusFor(doc, state.savedDocument);
      return {
        ...state,
        document: doc,
        evaluated,
        pieceErrors: validateDocumentPiecesDoc(doc, evaluated),
        lastValidEvaluated: evaluated.errors.length === 0 ? evaluated : state.lastValidEvaluated,
        lastModifiedPieceId:
          nextSaveStatus === SaveStatus.Saved ? null : state.lastModifiedPieceId,
        history: nextHistory,
        dragGhostEvaluated: null,
        notice: null,
        saveStatus: nextSaveStatus,
      };
    }
    case 'REDO': {
      const nextHistory = redo(state.history);
      if (nextHistory === state.history) return state;
      const doc = nextHistory.present;
      const evaluated = evaluatePatternDocument(doc);
      const nextSaveStatus = saveStatusFor(doc, state.savedDocument);
      return {
        ...state,
        document: doc,
        evaluated,
        pieceErrors: validateDocumentPiecesDoc(doc, evaluated),
        lastValidEvaluated: evaluated.errors.length === 0 ? evaluated : state.lastValidEvaluated,
        lastModifiedPieceId:
          nextSaveStatus === SaveStatus.Saved ? null : state.lastModifiedPieceId,
        history: nextHistory,
        dragGhostEvaluated: null,
        notice: null,
        saveStatus: nextSaveStatus,
      };
    }
    case 'ESCAPE': {
      if (state.history.transaction) {
        const nextHistory = cancelTransaction(state.history);
        const restored = nextHistory.present;
        const evaluated = evaluatePatternDocument(restored);
        return {
          ...state,
          document: restored,
          evaluated,
          pieceErrors: validateDocumentPiecesDoc(restored, evaluated),
          history: nextHistory,
          dragGhostEvaluated: null,
        };
      }
      if (state.activeLasso) {
        return {
          ...state,
          activeLasso: null,
          assistPreview: null,
          assistPreviewEvaluated: null,
        };
      }
      if (state.draftPointIds.length > 0) {
        return { ...state, draftPointIds: [], activeSnap: null };
      }
      return { ...state, tool: ToolKind.Select, selection: { kind: 'none' }, notice: null };
    }
    case 'CLEAR_NOTICE':
      return { ...state, notice: null };
    case 'SET_NOTICE':
      return { ...state, notice: action.notice };
    case 'SET_SAVE_STATUS':
      return {
        ...state,
        saveStatus: action.status,
        savedDocument: action.status === SaveStatus.Saved ? state.document : state.savedDocument,
        notice: action.message
          ? {
              kind: action.status === SaveStatus.Error ? 'error' : 'info',
              message: action.message,
            }
          : state.notice,
      };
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
    case 'JUMP_TO_GEOMETRY_ERROR': {
      const { field, error } = action.error;
      let nextViewport = state.viewport;
      if ('at' in error && error.at && field.kind === 'piece') {
        const piece = state.document.pieces.find((p) => p.id === field.id);
        if (piece) {
          const worldX = piece.placement.x + error.at.x;
          const worldY = piece.placement.y + error.at.y;
          nextViewport = {
            ...state.viewport,
            originX: worldX - 160 / state.viewport.pxPerMm,
            originY: worldY - 120 / state.viewport.pxPerMm,
          };
        }
      }
      return {
        ...state,
        viewport: nextViewport,
        activePieceId: field.kind === 'piece' ? field.id : state.activePieceId,
        selection: field.kind === 'piece' ? { kind: 'piece', id: field.id } : state.selection,
      };
    }
    case 'RENAME_PIECE':
      return withUpdatedDocument(state, {
        ...state.document,
        pieces: state.document.pieces.map((p) =>
          p.id === action.pieceId ? { ...p, name: action.name } : p,
        ),
      });
    case 'MOVE_PIECE':
      return withUpdatedDocument(state, {
        ...state.document,
        pieces: state.document.pieces.map((p) =>
          p.id === action.pieceId ? { ...p, placement: action.placement } : p,
        ),
      });
    case 'SET_CENTERLINE':
      return withUpdatedDocument(state, {
        ...state.document,
        pieces: state.document.pieces.map((p) =>
          p.id === action.pieceId ? { ...p, centerlineSegmentId: action.segmentId } : p,
        ),
        segments: state.document.segments.map((s) => {
          if (s.pieceId !== action.pieceId) return s;
          if (s.id === action.segmentId) return { ...s, role: SegmentRole.Centerline };
          if (s.role === SegmentRole.Centerline) return { ...s, role: SegmentRole.Outline };
          return s;
        }),
      });
    case 'UPDATE_SEGMENT_ROLE':
      return withUpdatedDocument(state, {
        ...state.document,
        segments: state.document.segments.map((s) =>
          s.id === action.segmentId ? { ...s, role: action.role } : s,
        ),
      });
    case 'TOGGLE_DISPLAY_UNIT': {
      const nextUnit = state.document.displayUnit === 'mm' ? 'cm' : 'mm';
      return {
        ...state,
        document: { ...state.document, displayUnit: nextUnit },
      };
    }
    case 'DUPLICATE_DOCUMENT': {
      const duplicated = duplicateDocumentDoc(state.document);
      const evaluated = evaluatePatternDocument(duplicated);
      const bounds = computeDocumentBounds(duplicated, evaluated);
      return {
        ...state,
        document: duplicated,
        evaluated,
        pieceErrors: validateDocumentPiecesDoc(duplicated, evaluated),
        lastValidEvaluated: evaluated.errors.length === 0 ? evaluated : state.lastValidEvaluated,
        lastModifiedPieceId: null,
        compareSegments: [null, null],
        savedDocument: null,
        history: createHistory(duplicated),
        selection: { kind: 'none' },
        activePieceId: duplicated.pieces[0]?.id ?? null,
        viewport: fitBoundsInViewport(bounds, 760, 520),
        fitRequestId: state.fitRequestId + 1,
        notice: { kind: 'info', message: `문서를 복제했습니다: ${duplicated.meta.title}` },
        saveStatus: SaveStatus.Unsaved,
      };
    }
    case 'SET_COMPARE_SEGMENTS':
      return { ...state, compareSegments: action.segmentIds };
    case 'PICK_COMPARE_SEGMENT': {
      const [first, second] = state.compareSegments;
      if (!first || second) {
        return { ...state, compareSegments: [action.segmentId, null] };
      }
      return { ...state, compareSegments: [first, action.segmentId] };
    }
    case 'SET_LASSO_SESSION':
      return {
        ...state,
        activeLasso: {
          path: action.path,
          selection: action.selection,
          initialText: action.initialText,
        },
        assistPreview: null,
        assistPreviewEvaluated: null,
      };
    case 'CLEAR_LASSO_SESSION':
      return {
        ...state,
        activeLasso: null,
        assistPreview: null,
        assistPreviewEvaluated: null,
      };
    case 'SET_ASSIST_PREVIEW':
      return {
        ...state,
        assistPreview: action.preview,
        assistPreviewEvaluated: action.preview
          ? evaluatePatternDocument(action.preview.next)
          : null,
      };
    case 'APPLY_ASSIST_DOCUMENT':
      return {
        ...withUpdatedDocument(state, action.document, true),
        activeLasso: null,
        assistPreview: null,
        assistPreviewEvaluated: null,
        notice: { kind: 'info', message: '영역 지정 수정 내용을 적용했습니다. (⌘Z로 실행 취소 가능)' },
      };
    case 'ADD_ANNOTATION': {
      const annotations = [...(state.document.annotations ?? []), action.annotation];
      return {
        ...withUpdatedDocument(state, { ...state.document, annotations }, true),
        activeLasso: null,
        assistPreview: null,
        assistPreviewEvaluated: null,
        notice: { kind: 'info', message: '도면에 메모를 남겼습니다.' },
      };
    }
    case 'TOGGLE_ANNOTATION_STATUS': {
      const annotations = (state.document.annotations ?? []).map((note) =>
        note.id === action.annotationId
          ? {
              ...note,
              status:
                note.status === AnnotationStatus.Open
                  ? AnnotationStatus.Resolved
                  : AnnotationStatus.Open,
            }
          : note,
      );
      return withUpdatedDocument(state, { ...state.document, annotations }, true);
    }
    case 'REMOVE_ANNOTATION': {
      const annotations = (state.document.annotations ?? []).filter(
        (note) => note.id !== action.annotationId,
      );
      return withUpdatedDocument(state, { ...state.document, annotations }, true);
    }
    case 'JUMP_TO_ANNOTATION': {
      const bounds = computeLassoBounds(action.annotation.path);
      const centerX = (bounds.minX + bounds.maxX) / 2;
      const centerY = (bounds.minY + bounds.maxY) / 2;
      return {
        ...state,
        viewport: {
          ...state.viewport,
          originX: centerX - 180 / state.viewport.pxPerMm,
          originY: centerY - 140 / state.viewport.pxPerMm,
        },
      };
    }
    case 'REQUEST_FIT':
      return { ...state, fitRequestId: state.fitRequestId + 1 };
  }
}
