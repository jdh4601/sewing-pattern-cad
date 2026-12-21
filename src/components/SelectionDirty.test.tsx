import { fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { App } from '../App';
import { createSkirtPracticeDocument } from '../ui/fixtures/skirtFixture';
import { createInitialState, editorReducer } from '../ui/state/reducer';
import { SaveStatus } from '../ui/state/types';

describe('Bug 1 & 2: selection cleanliness and saved-revision dirty tracking on undo/redo', () => {
  it('keeps_savedStatusAndNoModifiedBadge_whenClickingPointWithoutDragging', () => {
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: '연습 패턴 (치마)' }));

    expect(screen.getByLabelText('파일 저장 상태').textContent).toBe('파일 저장됨');
    expect(screen.queryByText('수정됨')).toBeNull();

    const board = screen.getByRole('img', { name: '패턴 작업 영역' });
    const hipPoint = within(board).getByRole('button', { name: /^앞판 엉덩이 옆점/ });

    // Simulate full mouse click sequence (pointerDown -> pointerUp -> click) with zero movement
    fireEvent.pointerDown(hipPoint, { clientX: 200, clientY: 200, button: 0, buttons: 1 });
    fireEvent.pointerUp(board, { clientX: 200, clientY: 200, button: 0, buttons: 0 });
    fireEvent.click(hipPoint);

    // Point is selected in Inspector, but document is still clean and piece is NOT marked 수정됨
    const inspector = screen.getByRole('region', { name: '선택 속성' });
    expect(within(inspector).getByText(/수식값 260/)).toBeTruthy();
    expect(screen.getByLabelText('파일 저장 상태').textContent).toBe('파일 저장됨');
    expect(screen.queryByText('수정됨')).toBeNull();
    expect(screen.getByRole<HTMLButtonElement>('button', { name: '실행 취소' }).disabled).toBe(true);
  });

  it('clears_unsavedStatus_whenUndoingBackToSavedStateWithCmdZ', () => {
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: '연습 패턴 (치마)' }));

    const board = screen.getByRole('img', { name: '패턴 작업 영역' });
    const hipPoint = within(board).getByRole('button', { name: /^앞판 엉덩이 옆점/ });
    fireEvent.click(hipPoint);

    // Nudge right by 1 mm -> becomes unsaved
    fireEvent.keyDown(board, { key: 'ArrowRight' });
    expect(screen.getByLabelText('파일 저장 상태').textContent).toBe('미저장 변경 있음');

    // Undo with Cmd+Z -> back to initial saved revision -> becomes saved again
    fireEvent.keyDown(board, { key: 'z', metaKey: true });
    expect(screen.getByLabelText('파일 저장 상태').textContent).toBe('파일 저장됨');
    expect(screen.queryByText('수정됨')).toBeNull();

    // Redo with Shift+Cmd+Z -> away from saved revision -> unsaved again
    fireEvent.keyDown(board, { key: 'z', metaKey: true, shiftKey: true });
    expect(screen.getByLabelText('파일 저장 상태').textContent).toBe('미저장 변경 있음');
  });

  it('tracks_savedRevisionAcrossMidSessionSaveUndoAndRedo_inReducer', () => {
    let state = createInitialState(createSkirtPracticeDocument());
    expect(state.saveStatus).toBe(SaveStatus.Saved);

    // Edit 1 -> unsaved, then save at Edit 1
    state = editorReducer(state, { type: 'SELECT', selection: { kind: 'point', id: 'f-hip-side' } });
    state = editorReducer(state, { type: 'NUDGE_SELECTED_POINT', delta: { x: 5, y: 0 } });
    expect(state.saveStatus).toBe(SaveStatus.Unsaved);
    state = editorReducer(state, { type: 'SET_SAVE_STATUS', status: SaveStatus.Saved });
    expect(state.saveStatus).toBe(SaveStatus.Saved);

    // Edit 2 -> unsaved
    state = editorReducer(state, { type: 'NUDGE_SELECTED_POINT', delta: { x: 2, y: 0 } });
    expect(state.saveStatus).toBe(SaveStatus.Unsaved);

    // Undo back to Edit 1 (saved revision) -> Saved
    state = editorReducer(state, { type: 'UNDO' });
    expect(state.saveStatus).toBe(SaveStatus.Saved);

    // Undo further to Edit 0 (before saved revision) -> Unsaved
    state = editorReducer(state, { type: 'UNDO' });
    expect(state.saveStatus).toBe(SaveStatus.Unsaved);

    // Redo forward to Edit 1 (saved revision) -> Saved
    state = editorReducer(state, { type: 'REDO' });
    expect(state.saveStatus).toBe(SaveStatus.Saved);
  });
});
