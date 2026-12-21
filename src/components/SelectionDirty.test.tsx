import { fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { App } from '../App';

describe('Bug 1: selecting a point without moving must not dirty document or mark piece modified', () => {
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
});
