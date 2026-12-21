import { describe, expect, it } from 'vitest';

import { createSquareDocument } from '../model/samples';
import { createSkirtPracticeDocument } from './fixtures/skirtFixture';
import { resolveShortcutCommand } from './shortcuts';
import { createInitialState, editorReducer } from './state/reducer';

describe('Task 09: keyboard shortcuts, IME guard, undo/redo, and protected delete', () => {
  it('maps_macShortcuts_forUndoRedoEscapeDeleteAndArrowNudge', () => {
    expect(
      resolveShortcutCommand({ key: 'z', metaKey: true, ctrlKey: false, shiftKey: false, isComposing: false, targetTagName: 'BODY' }),
    ).toEqual({ kind: 'undo' });

    expect(
      resolveShortcutCommand({ key: 'z', metaKey: true, ctrlKey: false, shiftKey: true, isComposing: false, targetTagName: 'BODY' }),
    ).toEqual({ kind: 'redo' });

    expect(
      resolveShortcutCommand({ key: 'Escape', metaKey: false, ctrlKey: false, shiftKey: false, isComposing: false, targetTagName: 'BODY' }),
    ).toEqual({ kind: 'escape' });

    expect(
      resolveShortcutCommand({ key: 'ArrowRight', metaKey: false, ctrlKey: false, shiftKey: false, isComposing: false, targetTagName: 'BODY' }),
    ).toEqual({ kind: 'nudge', delta: { x: 1, y: 0 } });

    expect(
      resolveShortcutCommand({ key: 'ArrowUp', metaKey: false, ctrlKey: false, shiftKey: true, isComposing: false, targetTagName: 'BODY' }),
    ).toEqual({ kind: 'nudge', delta: { x: 0, y: -5 } });
  });

  it('ignores_shortcuts_insideTextInputsAndDuringImeComposition', () => {
    expect(
      resolveShortcutCommand({ key: 'z', metaKey: true, ctrlKey: false, shiftKey: false, isComposing: false, targetTagName: 'INPUT' }),
    ).toBeNull();

    expect(
      resolveShortcutCommand({ key: 'ArrowLeft', metaKey: false, ctrlKey: false, shiftKey: false, isComposing: false, targetTagName: 'TEXTAREA' }),
    ).toBeNull();

    expect(
      resolveShortcutCommand({ key: 'z', metaKey: true, ctrlKey: false, shiftKey: false, isComposing: true, targetTagName: 'BODY' }),
    ).toBeNull();

    expect(
      resolveShortcutCommand({ key: 'Escape', metaKey: false, ctrlKey: false, shiftKey: false, isComposing: true, targetTagName: 'BODY' }),
    ).toBeNull();
  });

  it('reverts_entireDragInOneUndoStep_andSupportsRedo', () => {
    let state = createInitialState(createSkirtPracticeDocument());
    state = editorReducer(state, { type: 'BEGIN_DRAG_PREVIEW' });

    // Simulate multiple intermediate drag frames
    const midDoc = {
      ...state.document,
      points: state.document.points.map((p) =>
        p.id === 'f-hip-side' && p.x.kind === 'formula' ? { ...p, x: { ...p.x, offset: 2 } } : p,
      ),
    };
    state = editorReducer(state, { type: 'PREVIEW_DOCUMENT', document: midDoc });
    const finalDoc = {
      ...state.document,
      points: state.document.points.map((p) =>
        p.id === 'f-hip-side' && p.x.kind === 'formula' ? { ...p, x: { ...p.x, offset: 5 } } : p,
      ),
    };
    state = editorReducer(state, { type: 'COMMIT_DRAG_DOCUMENT', document: finalDoc });
    expect(state.evaluated.points.get('f-hip-side')?.x.value).toBe(265);
    expect(state.history.past).toHaveLength(1);

    // One undo restores original 260
    state = editorReducer(state, { type: 'UNDO' });
    expect(state.evaluated.points.get('f-hip-side')?.x.value).toBe(260);

    // Redo restores 265
    state = editorReducer(state, { type: 'REDO' });
    expect(state.evaluated.points.get('f-hip-side')?.x.value).toBe(265);
  });

  it('refuses_deletingPointReferencedBySegment_andShowsNotice', () => {
    let state = createInitialState(createSquareDocument());
    const initialCount = state.document.points.length;

    state = editorReducer(state, { type: 'DELETE_POINT', pointId: 'p1' });
    expect(state.document.points.length).toBe(initialCount);
    expect(state.notice?.message).toContain('참조');
  });
});
