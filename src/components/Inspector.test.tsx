import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { evaluatePatternDocument, movePointDoc } from '../ui/coreAdapter';
import { createSkirtPracticeDocument } from '../ui/fixtures/skirtFixture';
import { Inspector } from './Inspector';

describe('Task 03: Inspector for formula point, offset, lock, reset', () => {
  it('shows_formulaBaseOffsetAndResult_formattedInKorean', () => {
    const baseDoc = createSkirtPracticeDocument();
    const movedDoc = movePointDoc(baseDoc, 'f-hip-side', { x: 5, y: 0 });
    const evaluated = evaluatePatternDocument(movedDoc);

    render(
      <Inspector
        document={movedDoc}
        evaluated={evaluated}
        selection={{ kind: 'point', id: 'f-hip-side' }}
        onUpdatePointCoord={vi.fn()}
        onResetPointOffset={vi.fn()}
        onToggleAxisLock={vi.fn()}
        onSelectError={vi.fn()}
      />,
    );

    expect(screen.getByText('수식값 260 · 보정 +5 · 결과 265 mm')).toBeTruthy();
    expect(screen.getByText(/보정점/)).toBeTruthy();
  });

  it('calls_resetOffsetAndToggleLock_whenButtonsClicked', () => {
    const baseDoc = createSkirtPracticeDocument();
    const movedDoc = movePointDoc(baseDoc, 'f-hip-side', { x: 5, y: 0 });
    const evaluated = evaluatePatternDocument(movedDoc);
    const onResetPointOffset = vi.fn();
    const onToggleAxisLock = vi.fn();

    render(
      <Inspector
        document={movedDoc}
        evaluated={evaluated}
        selection={{ kind: 'point', id: 'f-hip-side' }}
        onUpdatePointCoord={vi.fn()}
        onResetPointOffset={onResetPointOffset}
        onToggleAxisLock={onToggleAxisLock}
        onSelectError={vi.fn()}
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: 'X축 보정 초기화' }));
    expect(onResetPointOffset).toHaveBeenCalledWith('f-hip-side', 'x');

    fireEvent.click(screen.getByRole('button', { name: 'X축 잠금' }));
    expect(onToggleAxisLock).toHaveBeenCalledWith('f-hip-side', 'x', true);
  });
});
