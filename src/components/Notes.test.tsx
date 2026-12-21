import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import type { Annotation } from '../model/document';
import { AnnotationStatus } from '../model/document';
import { Notes } from './Notes';

const SAMPLE_NOTES: Annotation[] = [
  {
    id: 'n1',
    path: [
      { x: 240, y: 160 },
      { x: 280, y: 160 },
      { x: 280, y: 200 },
    ],
    text: '앞판 엉덩이 옆선 5 mm 바깥으로',
    createdAt: '2026-12-21T11:00:00.000Z',
    status: AnnotationStatus.Open,
    targetIds: ['f-hip-side'],
  },
  {
    id: 'n2',
    path: [
      { x: 0, y: 580 },
      { x: 100, y: 580 },
      { x: 100, y: 620 },
    ],
    text: '밑단 정리 완료',
    createdAt: '2026-12-21T11:10:00.000Z',
    status: AnnotationStatus.Resolved,
    targetIds: ['f-hem-mid'],
  },
];

describe('Task 30: Notes panel (list, jump, rerun, resolve, remove)', () => {
  it('lists_openAndResolvedAnnotations_andTriggersJumpRerunResolve', () => {
    const onJump = vi.fn();
    const onRerun = vi.fn();
    const onToggleResolve = vi.fn();
    const onRemove = vi.fn();

    render(
      <Notes
        annotations={SAMPLE_NOTES}
        onJumpToNote={onJump}
        onRerunNote={onRerun}
        onToggleStatus={onToggleResolve}
        onRemoveNote={onRemove}
      />,
    );

    expect(screen.getByText('앞판 엉덩이 옆선 5 mm 바깥으로')).toBeTruthy();
    expect(screen.getByText('밑단 정리 완료')).toBeTruthy();
    expect(screen.getByText('열림 1 · 해결 1')).toBeTruthy();

    fireEvent.click(screen.getAllByRole('button', { name: '메모 위치로 이동' })[0]!);
    expect(onJump).toHaveBeenCalledWith(SAMPLE_NOTES[0]);

    fireEvent.click(screen.getAllByRole('button', { name: '메모 다시 실행' })[0]!);
    expect(onRerun).toHaveBeenCalledWith(SAMPLE_NOTES[0]);

    fireEvent.click(screen.getByRole('button', { name: '메모 해결 처리' }));
    expect(onToggleResolve).toHaveBeenCalledWith('n1');
  });
});
