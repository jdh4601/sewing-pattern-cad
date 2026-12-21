import { useEffect, useMemo, useReducer, useState } from 'react';

import type { AssistClient } from './ai/assistClient';
import { AssistBubble } from './components/AssistBubble';
import { AssistSettings } from './components/AssistSettings';
import { Board } from './components/Board';
import { Download } from './components/Download';
import { Export } from './components/Export';
import { Fields } from './components/Fields';
import { FileMenu } from './components/FileMenu';
import { Inspector } from './components/Inspector';
import { Measure } from './components/Measure';
import { Notes } from './components/Notes';
import { Pieces } from './components/Pieces';
import { PrintHelp } from './components/PrintHelp';
import { RecoveryDialog } from './components/RecoveryDialog';
import { Toolbar } from './components/Toolbar';
import { shouldShowWelcomeOnStart, Welcome } from './components/Welcome';
import { createSquareDocument } from './model/samples';
import type { AssistElement, RecoverySnapshot } from './ui/coreAdapter';
import {
  compareSegmentsDoc,
  createBrowserRecoveryStorage,
  createLazyBridgeAssistClient,
  formatDisplayLength,
  selectInLassoDoc,
} from './ui/coreAdapter';
import { useAssistClient } from './ui/assistContext';
import type { AssistSettingsState } from './ui/assistSettings';
import { loadAssistSettings, saveAssistSettings } from './ui/assistSettings';
import { createSkirtPracticeDocument } from './ui/fixtures/skirtFixture';
import { computeBubblePosition, computeLassoBounds } from './ui/lasso';
import type { PanelLayoutState } from './ui/panelLayout';
import { loadPanelLayout, savePanelLayout } from './ui/panelLayout';
import { fromDomKeyboardEvent } from './ui/shortcuts';
import { createInitialState, editorReducer } from './ui/state/reducer';
import { SaveStatus, ToolKind } from './ui/state/types';
import { docToScreen } from './ui/viewport';
import './ui/styles/editor.css';

const TOOL_LABELS: Record<ToolKind, string> = {
  [ToolKind.Select]: '선택 (드래그로 점 이동)',
  [ToolKind.Point]: '점 찍기',
  [ToolKind.Line]: '직선 그리기',
  [ToolKind.Spline]: '곡선 그리기',
  [ToolKind.MovePiece]: '조각 이동',
  [ToolKind.Measure]: '두 선 길이 비교',
  [ToolKind.Lasso]: '영역 지정 (노란 동그라미)',
};

export interface AppProps {
  /** Optional injectable AssistClient for tests; overrides context/settings client when supplied. */
  assistClient?: AssistClient | null;
}

export function App({ assistClient: propAssistClient }: AppProps = {}) {
  const contextAssistClient = useAssistClient();
  const [state, dispatch] = useReducer(editorReducer, undefined, () => createInitialState());
  const recoveryStorage = useMemo(() => createBrowserRecoveryStorage(), []);
  const [recoverySnapshot, setRecoverySnapshot] = useState<RecoverySnapshot | null>(null);
  const [recoveryError, setRecoveryError] = useState<string | null>(null);
  const [showExportDialog, setShowExportDialog] = useState(false);
  const [showPrintHelp, setShowPrintHelp] = useState(false);
  const [showWelcome, setShowWelcome] = useState(() => shouldShowWelcomeOnStart());
  const [showAssistSettings, setShowAssistSettings] = useState(false);
  const [assistSettings, setAssistSettings] = useState<AssistSettingsState>(() =>
    loadAssistSettings(),
  );
  const [panelLayout, setPanelLayout] = useState<PanelLayoutState>(() => loadPanelLayout());
  const toggleLeftPanel = () => {
    setPanelLayout((prev) => {
      const next = { ...prev, leftCollapsed: !prev.leftCollapsed };
      savePanelLayout(next);
      return next;
    });
    dispatch({ type: 'REQUEST_FIT' });
  };
  const toggleRightPanel = () => {
    setPanelLayout((prev) => {
      const next = { ...prev, rightCollapsed: !prev.rightCollapsed };
      savePanelLayout(next);
      return next;
    });
    dispatch({ type: 'REQUEST_FIT' });
  };
  const [pickedCandidate, setPickedCandidate] = useState<{
    element: AssistElement;
    nonce: number;
  } | null>(null);
  const [showLassoNumbers, setShowLassoNumbers] = useState(false);

  const injectedClient = propAssistClient ?? contextAssistClient;
  const effectiveAssistEnabled = injectedClient !== null || assistSettings.enabled;
  const activeAssistClient = useMemo<AssistClient | null>(() => {
    if (injectedClient) return injectedClient;
    if (!assistSettings.enabled || !assistSettings.token.trim()) return null;
    return createLazyBridgeAssistClient({
      url: assistSettings.bridgeUrl,
      token: assistSettings.token,
    });
  }, [assistSettings.bridgeUrl, assistSettings.enabled, assistSettings.token, injectedClient]);

  useEffect(() => {
    let active = true;
    void recoveryStorage.load().then((result) => {
      if (!active) return;
      if (result.ok && result.value) {
        setRecoverySnapshot(result.value);
      } else if (!result.ok) {
        setRecoveryError(result.error.message);
      }
    });
    return () => {
      active = false;
    };
  }, [recoveryStorage]);

  useEffect(() => {
    if (state.saveStatus !== SaveStatus.Unsaved) return;
    if (state.evaluated.errors.length > 0) return;
    const timer = window.setTimeout(() => {
      void recoveryStorage.save(state.document).then((res) => {
        if (!res.ok) {
          setRecoveryError(res.error.message);
        } else {
          setRecoveryError(null);
        }
      });
    }, 400);
    return () => window.clearTimeout(timer);
  }, [recoveryStorage, state.document, state.evaluated.errors.length, state.saveStatus]);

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

  const unitFactor = state.document.displayUnit === 'cm' ? 10 : 1;
  const pointerText = state.pointerDoc
    ? `X ${(state.pointerDoc.x / unitFactor).toFixed(1)} ${state.document.displayUnit} · Y ${(state.pointerDoc.y / unitFactor).toFixed(1)} ${state.document.displayUnit}`
    : `X — · Y — (${state.document.displayUnit})`;

  const activeComparison =
    state.compareSegments[0] && state.compareSegments[1]
      ? compareSegmentsDoc(
          state.document,
          state.evaluated,
          state.compareSegments[0],
          state.compareSegments[1],
        )
      : null;

  return (
    <div className="editor-shell">
      <header className="topbar" aria-label="상단 도구 모음">
        <div className="topbar-brand">
          <span className="topbar-app-name">sewing-pattern-cad</span>
          <span className="topbar-title">{state.document.meta.title}</span>
          {state.document.meta.practiceOnly && (
            <span className="badge badge-practice">연습용</span>
          )}
          <span className="badge">단위: {state.document.displayUnit}</span>
        </div>
        <div className="topbar-actions">
          <div className="topbar-group" role="group" aria-label="도면 선택">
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
          </div>
          <div className="topbar-group">
            <FileMenu
              document={state.document}
              saveStatus={state.saveStatus}
              onLoadDocument={(doc) => dispatch({ type: 'LOAD_DOCUMENT', document: doc })}
              onSaveSuccess={(filename) =>
                dispatch({
                  type: 'SET_SAVE_STATUS',
                  status: SaveStatus.Saved,
                  message: `파일을 저장했습니다: ${filename}`,
                })
              }
              onError={(message) =>
                dispatch({ type: 'SET_SAVE_STATUS', status: SaveStatus.Error, message })
              }
            />
          </div>
          <div className="topbar-group" role="group" aria-label="편집 이력">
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
          </div>
          <div className="topbar-group" role="group" aria-label="출력 및 안내">
            <Download
              document={state.document}
              evaluated={state.evaluated}
              activePieceId={state.activePieceId}
            />
            <button
              type="button"
              className="btn btn-primary"
              aria-label="내보내기 대화상자 열기"
              onClick={() => setShowExportDialog(true)}
            >
              내보내기 (DXF/PDF)
            </button>
            <button
              type="button"
              className="btn"
              aria-label="인쇄 안내 열기"
              onClick={() => setShowPrintHelp(true)}
            >
              인쇄 안내
            </button>
            <button
              type="button"
              className="btn"
              aria-label="자연어 수정 설정 열기"
              onClick={() => setShowAssistSettings(true)}
            >
              자연어 수정 설정
            </button>
            <button
              type="button"
              className="btn"
              aria-label="시작 안내 열기"
              onClick={() => setShowWelcome(true)}
            >
              시작 안내
            </button>
          </div>
        </div>
      </header>

      <div
        className={`editor-body${panelLayout.leftCollapsed ? ' is-left-collapsed' : ''}${panelLayout.rightCollapsed ? ' is-right-collapsed' : ''}`}
      >
        <aside
          className={`panel-left${panelLayout.leftCollapsed ? ' is-collapsed' : ''}`}
          aria-label="치수와 조각 패널"
        >
          {!panelLayout.leftCollapsed && (
            <div id="panel-left-content" className="panel-content">
              <Pieces
                document={state.document}
                pieceErrors={state.pieceErrors}
                activePieceId={state.activePieceId}
                lastModifiedPieceId={state.lastModifiedPieceId}
                showGuides={state.showGuides}
                onSelectPiece={(pieceId) => dispatch({ type: 'SET_ACTIVE_PIECE', pieceId })}
                onRenamePiece={(pieceId, name) => dispatch({ type: 'RENAME_PIECE', pieceId, name })}
                onMovePiece={(pieceId, placement) =>
                  dispatch({ type: 'MOVE_PIECE', pieceId, placement })
                }
                onSetCenterline={(pieceId, segmentId) =>
                  dispatch({ type: 'SET_CENTERLINE', pieceId, segmentId })
                }
                onToggleGuides={() => dispatch({ type: 'TOGGLE_GUIDES' })}
                onToggleUnit={() => dispatch({ type: 'TOGGLE_DISPLAY_UNIT' })}
                onDuplicateDocument={() => dispatch({ type: 'DUPLICATE_DOCUMENT' })}
                onJumpToError={(error) => dispatch({ type: 'JUMP_TO_GEOMETRY_ERROR', error })}
              />
              <Fields
                document={state.document}
                evaluated={state.evaluated}
                focusedVariableId={state.focusedVariableId}
                onUpdateDimension={(id, patch) => dispatch({ type: 'UPDATE_DIMENSION', id, patch })}
                onAddDimension={(name, value) => dispatch({ type: 'ADD_DIMENSION', name, value })}
                onRemoveDimension={(id) => dispatch({ type: 'REMOVE_DIMENSION', id })}
                onUpdateVariable={(id, patch) => dispatch({ type: 'UPDATE_VARIABLE', id, patch })}
                onAddVariable={(name, expression) =>
                  dispatch({ type: 'ADD_VARIABLE', name, expression })
                }
                onRemoveVariable={(id) => dispatch({ type: 'REMOVE_VARIABLE', id })}
              />
            </div>
          )}
          <button
            type="button"
            className="panel-toggle panel-toggle-left"
            aria-label={panelLayout.leftCollapsed ? '왼쪽 패널 펼치기' : '왼쪽 패널 접기'}
            aria-expanded={!panelLayout.leftCollapsed}
            aria-controls="panel-left-content"
            title={panelLayout.leftCollapsed ? '왼쪽 패널 펼치기' : '왼쪽 패널 접기'}
            onClick={toggleLeftPanel}
          >
            <span aria-hidden="true">{panelLayout.leftCollapsed ? '›' : '‹'}</span>
          </button>
        </aside>

        <main className="workspace-center">
          {recoveryError && (
            <div className="notice-banner notice-error" role="alert">
              <span>{recoveryError}</span>
              <button
                type="button"
                className="btn-icon"
                aria-label="자동 복구 오류 닫기"
                onClick={() => setRecoveryError(null)}
              >
                ×
              </button>
            </div>
          )}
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
            pieceErrors={state.pieceErrors}
            lastModifiedPieceId={state.lastModifiedPieceId}
            compareSegments={state.compareSegments}
            viewport={state.viewport}
            fitRequestId={state.fitRequestId}
            selection={state.selection}
            tool={state.tool}
            snapSettings={state.snapSettings}
            connectMode={state.connectMode}
            activeSnap={state.activeSnap}
            draftPointIds={state.draftPointIds}
            activeLasso={state.activeLasso}
            showLassoNumbers={showLassoNumbers}
            assistPreview={state.assistPreview}
            assistPreviewEvaluated={state.assistPreviewEvaluated}
            showGuides={state.showGuides}
            pointerDoc={state.pointerDoc}
            onSelect={(selection) => dispatch({ type: 'SELECT', selection })}
            onPickCompareSegment={(segmentId) =>
              dispatch({ type: 'PICK_COMPARE_SEGMENT', segmentId })
            }
            onPointerMoveDoc={(point) => dispatch({ type: 'SET_POINTER', point })}
            onActiveSnapChange={(snap) => dispatch({ type: 'SET_ACTIVE_SNAP', snap })}
            onDraftAddPoint={(docPoint, existingPointId) =>
              dispatch({ type: 'DRAFT_ADD_POINT', docPoint, existingPointId })
            }
            onCompleteLasso={(path, selection) =>
              dispatch({ type: 'SET_LASSO_SESSION', path, selection })
            }
            onPickLassoCandidate={(element) =>
              setPickedCandidate((prev) => ({ element, nonce: (prev?.nonce ?? 0) + 1 }))
            }
            onSelectAnnotation={(annotation) => {
              const selection = selectInLassoDoc(state.document, state.evaluated, annotation.path);
              dispatch({
                type: 'SET_LASSO_SESSION',
                path: annotation.path,
                selection,
                initialText: annotation.text,
              });
            }}
            onViewportChange={(viewport) => dispatch({ type: 'SET_VIEWPORT', viewport })}
            onBeginDrag={() => dispatch({ type: 'BEGIN_DRAG_PREVIEW' })}
            onPreviewDocument={(document) => dispatch({ type: 'PREVIEW_DOCUMENT', document })}
            onCommitDragDocument={(document) =>
              dispatch({ type: 'COMMIT_DRAG_DOCUMENT', document })
            }
            renderBubbleOverlay={(boardSize) => {
              if (!state.activeLasso) return null;
              const bounds = computeLassoBounds(state.activeLasso.path);
              const topLeft = docToScreen({ x: bounds.minX, y: bounds.minY }, state.viewport);
              const bottomRight = docToScreen({ x: bounds.maxX, y: bounds.maxY }, state.viewport);
              const pos = computeBubblePosition(
                {
                  minX: Math.min(topLeft.x, bottomRight.x),
                  minY: Math.min(topLeft.y, bottomRight.y),
                  maxX: Math.max(topLeft.x, bottomRight.x),
                  maxY: Math.max(topLeft.y, bottomRight.y),
                },
                boardSize,
                { width: 296, height: 124 },
              );
              return (
                <AssistBubble
                  key={`${state.activeLasso.path.length}-${state.activeLasso.initialText ?? ''}`}
                  document={state.document}
                  evaluated={state.evaluated}
                  path={state.activeLasso.path}
                  selection={state.activeLasso.selection}
                  initialText={state.activeLasso.initialText}
                  assistEnabled={effectiveAssistEnabled}
                  client={activeAssistClient}
                  positionStyle={{ left: `${pos.left}px`, top: `${pos.top}px` }}
                  pickedCandidate={pickedCandidate}
                  onShowNumbersChange={setShowLassoNumbers}
                  onPreviewChange={(preview) => dispatch({ type: 'SET_ASSIST_PREVIEW', preview })}
                  onApply={(nextDoc) =>
                    dispatch({ type: 'APPLY_ASSIST_DOCUMENT', document: nextDoc })
                  }
                  onSaveNote={(annotation) => dispatch({ type: 'ADD_ANNOTATION', annotation })}
                  onOpenSettings={() => setShowAssistSettings(true)}
                  onClose={() => dispatch({ type: 'CLEAR_LASSO_SESSION' })}
                />
              );
            }}
          />
        </main>

        <aside
          className={`panel-right${panelLayout.rightCollapsed ? ' is-collapsed' : ''}`}
          aria-label="속성 패널"
        >
          <button
            type="button"
            className="panel-toggle panel-toggle-right"
            aria-label={panelLayout.rightCollapsed ? '오른쪽 패널 펼치기' : '오른쪽 패널 접기'}
            aria-expanded={!panelLayout.rightCollapsed}
            aria-controls="panel-right-content"
            title={panelLayout.rightCollapsed ? '오른쪽 패널 펼치기' : '오른쪽 패널 접기'}
            onClick={toggleRightPanel}
          >
            <span aria-hidden="true">{panelLayout.rightCollapsed ? '‹' : '›'}</span>
          </button>
          {!panelLayout.rightCollapsed && (
            <div id="panel-right-content" className="panel-content">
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
                onUpdateSegmentRole={(segmentId, role) =>
                  dispatch({ type: 'UPDATE_SEGMENT_ROLE', segmentId, role })
                }
                onSelectError={(field) => dispatch({ type: 'JUMP_TO_ERROR', field })}
              />
              <Measure
                document={state.document}
                evaluated={state.evaluated}
                segmentIds={state.compareSegments}
                onSelectCompareSegments={(segmentIds) =>
                  dispatch({ type: 'SET_COMPARE_SEGMENTS', segmentIds })
                }
              />
              <Notes
                annotations={state.document.annotations ?? []}
                onJumpToNote={(annotation) => dispatch({ type: 'JUMP_TO_ANNOTATION', annotation })}
                onRerunNote={(annotation) => {
                  const selection = selectInLassoDoc(
                    state.document,
                    state.evaluated,
                    annotation.path,
                  );
                  dispatch({ type: 'JUMP_TO_ANNOTATION', annotation });
                  dispatch({
                    type: 'SET_LASSO_SESSION',
                    path: annotation.path,
                    selection,
                    initialText: annotation.text,
                  });
                }}
                onToggleStatus={(annotationId) =>
                  dispatch({ type: 'TOGGLE_ANNOTATION_STATUS', annotationId })
                }
                onRemoveNote={(annotationId) =>
                  dispatch({ type: 'REMOVE_ANNOTATION', annotationId })
                }
              />
            </div>
          )}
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
          {activeComparison && (
            <span>
              선 길이 차이:{' '}
              {Math.abs(activeComparison.diff) < 0.005
                ? `0 ${state.document.displayUnit}`
                : `${activeComparison.diff > 0 ? '+' : '-'}${formatDisplayLength(Math.abs(activeComparison.diff), state.document.displayUnit)}`}
            </span>
          )}
          <span>도구: {TOOL_LABELS[state.tool]}</span>
        </div>
      </footer>
      {showExportDialog && (
        <Export
          document={state.document}
          evaluated={state.evaluated}
          pieceErrors={state.pieceErrors}
          onClose={() => setShowExportDialog(false)}
          onOpenPrintHelp={() => {
            setShowExportDialog(false);
            setShowPrintHelp(true);
          }}
        />
      )}

      {showPrintHelp && <PrintHelp onClose={() => setShowPrintHelp(false)} />}

      {showAssistSettings && (
        <AssistSettings
          settings={assistSettings}
          onSave={(next) => {
            saveAssistSettings(next);
            setAssistSettings(next);
          }}
          onClose={() => setShowAssistSettings(false)}
        />
      )}

      {showWelcome && (
        <Welcome
          onStartPractice={() => {
            dispatch({ type: 'LOAD_DOCUMENT', document: createSkirtPracticeDocument() });
            setShowWelcome(false);
          }}
          onStartBlank={() => {
            dispatch({ type: 'NEW_BLANK_DOCUMENT' });
            setShowWelcome(false);
          }}
          onClose={() => setShowWelcome(false)}
        />
      )}

      {recoverySnapshot && (
        <RecoveryDialog
          snapshot={recoverySnapshot}
          onRestore={(doc) => {
            dispatch({ type: 'LOAD_DOCUMENT', document: doc });
            setRecoverySnapshot(null);
          }}
          onDiscard={() => {
            void recoveryStorage.clear();
            setRecoverySnapshot(null);
          }}
          onClose={() => setRecoverySnapshot(null)}
        />
      )}
    </div>
  );
}
