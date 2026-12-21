import { fireEvent, render, screen, within } from '@testing-library/react';
import { expect, it } from 'vitest';
import { App } from '../../../src/App';

function squareBoard() {
  render(<App />);
  return screen.getByRole('img', { name: '패턴 작업 영역' });
}

function corner(board: HTMLElement) {
  return within(board).getByRole('button', { name: /^p1 \(자유점/ });
}

function clientPosition(board: HTMLElement, x: number, y: number) {
  const [originX, originY, viewWidth, viewHeight] = board.getAttribute('viewBox')?.split(' ').map(Number) ?? [];
  if (originX === undefined || originY === undefined || !viewWidth || !viewHeight) {
    throw new Error('Missing drawing viewBox');
  }
  const { left, top } = board.getBoundingClientRect();
  return {
    clientX: left + (x - originX) * Number(board.getAttribute('width')) / viewWidth,
    clientY: top + (y - originY) * Number(board.getAttribute('height')) / viewHeight,
    pointerId: 1,
    pointerType: 'mouse',
    button: 0,
  };
}

it('records a drag with multiple previews as a single keyboard undo step', () => {
  const board = squareBoard();
  const undo = screen.getByRole<HTMLButtonElement>('button', { name: '실행 취소' });
  const redo = screen.getByRole<HTMLButtonElement>('button', { name: '다시 실행' });
  const cornerX = () => corner(board).getAttribute('data-doc-x');

  expect(cornerX()).toBe('0');
  fireEvent.pointerDown(corner(board), { ...clientPosition(board, 0, 0), buttons: 1 });
  fireEvent.pointerMove(board, { ...clientPosition(board, 10, 10), buttons: 1 });
  expect(cornerX()).toBe('10');
  expect(undo.disabled).toBe(true);
  fireEvent.pointerMove(board, { ...clientPosition(board, 20, 30), buttons: 1 });
  expect(cornerX()).toBe('20');
  expect(undo.disabled).toBe(true);
  fireEvent.pointerUp(board, clientPosition(board, 20, 30));

  expect(cornerX()).toBe('20');
  expect(corner(board).getAttribute('data-doc-y')).toBe('30');
  expect(undo.disabled).toBe(false);
  fireEvent.keyDown(board, { key: 'z', metaKey: true });
  expect(cornerX()).toBe('0');
  expect(corner(board).getAttribute('data-doc-y')).toBe('0');
  expect(undo.disabled).toBe(true);
  expect(redo.disabled).toBe(false);

  fireEvent.keyDown(board, { key: 'z', metaKey: true, shiftKey: true });
  expect(cornerX()).toBe('20');
  expect(corner(board).getAttribute('data-doc-y')).toBe('30');
  expect(redo.disabled).toBe(true);
});

it('refuses Delete on a connected point and preserves the two incident outline paths', () => {
  const board = squareBoard();
  const path = (id: string) => within(board).getByRole('button', { name: new RegExp(`외곽선 직선 \\(${id}\\)$`) });
  const incidentPaths = () => [path('s1').getAttribute('d'), path('s4').getAttribute('d')];
  const before = incidentPaths();
  const marker = corner(board);
  fireEvent.click(marker);
  marker.focus();
  fireEvent.keyDown(marker, { key: 'Delete' });

  expect(screen.getByRole('alert').textContent).toMatch(/삭제할 수 없습니다.*참조|참조.*삭제할 수 없습니다/);
  expect(corner(board).getAttribute('data-doc-x')).toBe('0');
  expect(corner(board).getAttribute('data-doc-y')).toBe('0');
  expect(incidentPaths()).toEqual(before);
  expect(board.querySelectorAll('[data-point-id]')).toHaveLength(4);
  expect(board.querySelectorAll('[data-segment-id]')).toHaveLength(4);
  expect(screen.getByRole<HTMLButtonElement>('button', { name: '실행 취소' }).disabled).toBe(true);
});
