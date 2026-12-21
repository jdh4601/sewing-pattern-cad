import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { createSkirtPracticeDocument } from '../ui/fixtures/skirtFixture';
import { RecoveryDialog } from './RecoveryDialog';

describe('Task 14: RecoveryDialog prompt and save failure banner', () => {
  it('offers_restoreAndDiscard_distinguishingAutoRecoveryFromSavedFiles', () => {
    const doc = createSkirtPracticeDocument();
    const onRestore = vi.fn();
    const onDiscard = vi.fn();

    render(
      <RecoveryDialog
        snapshot={{ document: doc, savedAt: '2026-12-21T10:00:00.000Z' }}
        onRestore={onRestore}
        onDiscard={onDiscard}
        onClose={vi.fn()}
      />,
    );

    expect(screen.getByRole('dialog', { name: '자동 복구본 발견' })).toBeTruthy();
    expect(screen.getByText(/고무줄 치마/)).toBeTruthy();
    expect(screen.getByText(/직접 저장한 파일과 별개/)).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: '복구본 열기' }));
    expect(onRestore).toHaveBeenCalledWith(doc);

    fireEvent.click(screen.getByRole('button', { name: '복구본 삭제' }));
    expect(onDiscard).toHaveBeenCalledTimes(1);
  });
});
