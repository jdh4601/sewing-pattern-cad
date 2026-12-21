import { useEffect, useReducer } from 'react';

import { Board } from './components/Board';
import { Download } from './components/Download';
import { Fields } from './components/Fields';
import { Inspector } from './components/Inspector';
import { Toolbar } from './components/Toolbar';
import { createSquareDocument } from './model/samples';
import { createSkirtPracticeDocument } from './ui/fixtures/skirtFixture';
import { fromDomKeyboardEvent } from './ui/shortcuts';
import { createInitialState, editorReducer } from './ui/state/reducer';
import { ToolKind } from './ui/state/types';
import './ui/styles/editor.css';

const TOOL_LABELS: Record<ToolKind, string> = {
  [ToolKind.Select]: '선택 (드래그로 점 이동)',
  [ToolKind.Point]: '점 찍기',
  [ToolKind.Line]: '직선 그리기',
  [ToolKind.Spline]: '곡선 그리기',
  [ToolKind.MovePiece]: '조각 이동',
  [ToolKind.Measure]: '두 선 길이 비교',
};

export function App() {
  const [state, dispatch] = useReducer(editorReducer, undefined, () => createInitialState());

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const cmd = fromDomKeyboardEvent(event);
      if (!cmd) return;
      event.preventDefault();
      if (cmd.kind === 'undo') dispatch({ type: 'UNDO' });
      else if (cmd.kind === 'redo') dispatch({ type: 'REDO' });
      else if (cmd.kind === 'escape') dispatch({ type: 'ESCAPE' });
      else if (cmd.kind === 'nudge') dispatch({ type: 'NUDGE_SELECTED_POINT', delta: cmd.delta });
      else if (cmd.kind === 'delete') {
        if (state.selection.kind === 'point') {
          dispatch({ type: 'DELETE_POINT', pointId: state.selection.id });
        } else if (state.selection.kind === 'segment') {
          dispatch({ type: 'DELETE_SEGMENT', segmentId: state.selection.id });
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [state.selection]);

  const pointerText = state.pointerDoc
    ? `X ${state.pointerDoc.x.toFixed(1)} ${state.document.displayUnit} · Y ${state.pointerDoc.y.toFixed(1)} ${state.document.displayUnit}`
    : `X — · Y — (${state.document.displayUnit})`;

  return (
    <div className="editor-shell">
      <header className="topbar" aria-label="상단 도구 모음">
        <div className="topbar-brand">
          <span>sewing-pattern-cad</span>
          <span className="topbar-title">{state.document.meta.title}</span>
          {state.document.meta.practiceOnly && (
            <span className="badge badge-practice">연습용</span>
          )}
        </div>
        <div className="topbar-brand">
          <button
            type="button"
            className="btn"
            onClick={() => dispatch({ type: 'NEW_BLANK_DOCUMENT' })}
          >
            빈 도면
          </button>
          <button
            type="button"
            className="btn"
            onClick={() => dispatch({ type: 'LOAD_DOCUMENT', document: createSquareDocument() })}
          >
            새 도면
          </button>
          <button
            type="button"
            className="btn"
            onClick={() =>
              dispatch({ type: 'LOAD_DOCUMENT', document: createSkirtPracticeDocument() })
            }
          >
            연습 패턴 (치마)
          </button>
          <button
            type="button"
            className="btn"
            aria-label="실행 취소"
            disabled={state.history.past.length === 0}
            title="실행 취소 (⌘Z)"
            onClick={() => dispatch({ type: 'UNDO' })}
          >
            실행 취소
          </button>
          <button
            type="button"
            className="btn"
            aria-label="다시 실행"
            disabled={state.history.future.length === 0}
            title="다시 실행 (⇧⌘Z)"
            onClick={() => dispatch({ type: 'REDO' })}
          >
            다시 실행
          </button>
          <Download
            document={state.document}
            evaluated={state.evaluated}
            activePieceId={state.activePieceId}
          />
          <span className="badge">단위: {state.document.displayUnit}</span>
        </div>
      </header>

      <div className="editor-body">
        <aside className="panel-left" aria-label="치수와 조각 패널">
          <section className="panel-section">
            <h2>조각</h2>
            <p className="muted">{state.document.pieces.map((p) => p.name).join(', ')}</p>
          </section>
          <Fields
            document={state.document}
            evaluated={state.evaluated}
            focusedVariableId={state.focusedVariableId}
            onUpdateDimension={(id, patch) => dispatch({ type: 'UPDATE_DIMENSION', id, patch })}
            onAddDimension={(name, value) => dispatch({ type: 'ADD_DIMENSION', name, value })}
            onRemoveDimension={(id) => dispatch({ type: 'REMOVE_DIMENSION', id })}
            onUpdateVariable={(id, patch) => dispatch({ type: 'UPDATE_VARIABLE', id, patch })}
            onAddVariable={(name, expression) => dispatch({ type: 'ADD_VARIABLE', name, expression })}
            onRemoveVariable={(id) => dispatch({ type: 'REMOVE_VARIABLE', id })}
          />
        </aside>

        <main className="workspace-center">
          {state.notice && (
            <div
              className={`notice-banner notice-${state.notice.kind}`}
              role="alert"
            >
              <span>{state.notice.message}</span>
              <button
                type="button"
                className="btn-icon"
                aria-label="알림 닫기"
                onClick={() => dispatch({ type: 'CLEAR_NOTICE' })}
              >
                ×
              </button>
            </div>
          )}
          <Toolbar
            tool={state.tool}
            unit={state.document.displayUnit}
            snapSettings={state.snapSettings}
            connectMode={state.connectMode}
            draftPointCount={state.draftPointIds.length}
            onSelectTool={(tool) => dispatch({ type: 'SET_TOOL', tool })}
            onUpdateSnap={(patch) => dispatch({ type: 'UPDATE_SNAP_SETTINGS', patch })}
            onChangeConnectMode={(mode) => dispatch({ type: 'SET_CONNECT_MODE', mode })}
            onPlaceNumericPoint={(xMm, yMm) =>
              dispatch({ type: 'PLACE_NUMERIC_POINT', xMm, yMm })
            }
            onFinishDraft={() => dispatch({ type: 'FINISH_DRAFT_SEGMENT' })}
            onCancelDraft={() => dispatch({ type: 'CANCEL_DRAFT_SEGMENT' })}
          />
          <Board
            document={state.document}
            evaluated={state.evaluated}
            lastValidEvaluated={state.lastValidEvaluated}
            dragGhostEvaluated={state.dragGhostEvaluated}
            viewport={state.viewport}
            selection={state.selection}
            tool={state.tool}
            snapSettings={state.snapSettings}
            connectMode={state.connectMode}
            activeSnap={state.activeSnap}
            draftPointIds={state.draftPointIds}
            showGuides={state.showGuides}
            pointerDoc={state.pointerDoc}
            onSelect={(selection) => dispatch({ type: 'SELECT', selection })}
            onPointerMoveDoc={(point) => dispatch({ type: 'SET_POINTER', point })}
            onActiveSnapChange={(snap) => dispatch({ type: 'SET_ACTIVE_SNAP', snap })}
            onDraftAddPoint={(docPoint, existingPointId) =>
              dispatch({ type: 'DRAFT_ADD_POINT', docPoint, existingPointId })
            }
            onViewportChange={(viewport) => dispatch({ type: 'SET_VIEWPORT', viewport })}
            onBeginDrag={() => dispatch({ type: 'BEGIN_DRAG_PREVIEW' })}
            onPreviewDocument={(document) => dispatch({ type: 'PREVIEW_DOCUMENT', document })}
            onCommitDragDocument={(document) =>
              dispatch({ type: 'COMMIT_DRAG_DOCUMENT', document })
            }
          />
        </main>

        <aside className="panel-right" aria-label="속성 패널">
          <Inspector
            document={state.document}
            evaluated={state.evaluated}
            selection={state.selection}
            onUpdatePointCoord={(pointId, axis, coordinate) =>
              dispatch({ type: 'UPDATE_POINT_COORD', pointId, axis, coordinate })
            }
            onResetPointOffset={(pointId, axis) =>
              dispatch({ type: 'RESET_POINT_OFFSET', pointId, axis })
            }
            onToggleAxisLock={(pointId, axis, locked) =>
              dispatch({ type: 'TOGGLE_AXIS_LOCK', pointId, axis, locked })
            }
            onSelectError={(field) => dispatch({ type: 'JUMP_TO_ERROR', field })}
          />
        </aside>
      </div>

      <footer className="statusbar" aria-label="상태 표시줄">
        <div className="statusbar-group">
          <span>{pointerText}</span>
          <span>단위: {state.document.displayUnit}</span>
          <span>
            스냅:{' '}
            {state.activeSnap
              ? state.activeSnap.label
              : state.snapSettings.endpoint || state.snapSettings.midpoint || state.snapSettings.grid
                ? '대기 중'
                : '꺼짐'}
          </span>
        </div>
        <div className="statusbar-group">
          <span>도구: {TOOL_LABELS[state.tool]}</span>
        </div>
      </footer>
    </div>
  );
}
