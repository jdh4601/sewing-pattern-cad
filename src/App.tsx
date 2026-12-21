import { useReducer } from 'react';

import { Board } from './components/Board';
import { Fields } from './components/Fields';
import { createInitialState, editorReducer } from './ui/state/reducer';
import './ui/styles/editor.css';

export function App() {
  const [state, dispatch] = useReducer(editorReducer, undefined, () => createInitialState());

  const pointerText = state.pointerDoc
    ? `X ${state.pointerDoc.x.toFixed(1)} ${state.document.displayUnit} · Y ${state.pointerDoc.y.toFixed(1)} ${state.document.displayUnit}`
    : `X — · Y — (${state.document.displayUnit})`;

  return (
    <div className="editor-shell">
      <header className="topbar" aria-label="상단 도구 모음">
        <div className="topbar-brand">
          <span>pattern-cad</span>
          <span className="topbar-title">{state.document.meta.title}</span>
          {state.document.meta.practiceOnly && (
            <span className="badge badge-practice">연습용</span>
          )}
        </div>
        <div className="topbar-brand">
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
            onUpdateDimension={(id, patch) => dispatch({ type: 'UPDATE_DIMENSION', id, patch })}
            onAddDimension={(name, value) => dispatch({ type: 'ADD_DIMENSION', name, value })}
            onRemoveDimension={(id) => dispatch({ type: 'REMOVE_DIMENSION', id })}
            onUpdateVariable={(id, patch) => dispatch({ type: 'UPDATE_VARIABLE', id, patch })}
            onAddVariable={(name, expression) => dispatch({ type: 'ADD_VARIABLE', name, expression })}
            onRemoveVariable={(id) => dispatch({ type: 'REMOVE_VARIABLE', id })}
          />
        </aside>

        <main className="workspace-center">
          <Board
            document={state.document}
            evaluated={state.evaluated}
            lastValidEvaluated={state.lastValidEvaluated}
            viewport={state.viewport}
            selection={state.selection}
            showGuides={state.showGuides}
            pointerDoc={state.pointerDoc}
            onSelect={(selection) => dispatch({ type: 'SELECT', selection })}
            onPointerMoveDoc={(point) => dispatch({ type: 'SET_POINTER', point })}
          />
        </main>

        <aside className="panel-right" aria-label="속성 패널">
          <section className="panel-section">
            <h2>속성</h2>
            <p className="muted">작업 영역에서 점이나 선을 선택하세요.</p>
          </section>
        </aside>
      </div>

      <footer className="statusbar" aria-label="상태 표시줄">
        <div className="statusbar-group">
          <span>{pointerText}</span>
          <span>단위: {state.document.displayUnit}</span>
        </div>
        <div className="statusbar-group">
          <span>도구: 선택</span>
        </div>
      </footer>
    </div>
  );
}
