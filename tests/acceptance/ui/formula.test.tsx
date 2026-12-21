import { fireEvent, render, screen, within } from '@testing-library/react';
import { expect, it } from 'vitest';
import { App } from '../../../src/App';

function openPracticeSkirt() {
  render(<App />);
  fireEvent.click(screen.getByRole('button', { name: '연습 패턴 (치마)' }));
  return {
    expression: screen.getByRole('textbox', { name: '변수 엉덩이선폭 수식' }),
    result: screen.getByLabelText('변수 엉덩이선폭 계산 결과'),
    board: screen.getByRole('img', { name: '패턴 작업 영역' }),
    download: screen.getByRole<HTMLButtonElement>('button', { name: '현재 조각 DXF 내려받기' }),
  };
}

function editExpression(input: HTMLElement, value: string) {
  fireEvent.change(input, { target: { value } });
  fireEvent.keyDown(input, { key: 'Enter' });
}

const largeNumber = '9'.repeat(200);

it.each([
  { kind: 'syntax', formula: '3 + )', message: /수식 구문 오류 \(5번째 글자\)/ },
  { kind: 'unknown name', formula: '모르는치수 + 1', message: /알 수 없는 이름.*모르는치수/ },
  { kind: 'division by zero', formula: '엉덩이둘레 / 0', message: /0으로 나눌 수 없습니다/ },
  { kind: 'cycle', formula: '엉덩이선폭 + 1', message: /순환 참조 오류/ },
  { kind: 'non-finite value', formula: `${largeNumber} * ${largeNumber}`, message: /유한한 숫자가 아닙니다/ },
])('reports $kind inline and recovers after editing the formula', ({ formula, message }) => {
  const { expression, result, board, download } = openPracticeSkirt();
  const formulaTable = screen.getByRole('region', { name: '수식 변수표' });

  expect(result.textContent).toBe('260 mm');
  expect(download.disabled).toBe(false);
  editExpression(expression, formula);

  expect(within(formulaTable).getByRole('alert').textContent).toMatch(message);
  expect(result.textContent).toBe('오류');
  expect(screen.getByRole('status').textContent).toContain('마지막 정상 도형');
  expect(within(board).getByRole('button', { name: /^앞판 엉덩이 옆점.*X 260\.0 mm/ })).toBeTruthy();
  expect(download.disabled).toBe(true);

  editExpression(expression, '(엉덩이둘레 + 전체여유량) / 4 + 10');

  expect(within(formulaTable).queryByRole('alert')).toBeNull();
  expect(screen.queryByRole('status')).toBeNull();
  expect(result.textContent).toBe('270 mm');
  expect(within(board).getByRole('button', { name: /^앞판 엉덩이 옆점.*X 270\.0 mm/ })).toBeTruthy();
  expect(download.disabled).toBe(false);
});

it('keeps the formula draft uncommitted through IME Enter and applies it after composition', () => {
  const { expression, result, board } = openPracticeSkirt();
  const undo = screen.getByRole<HTMLButtonElement>('button', { name: '실행 취소' });

  fireEvent.compositionStart(expression);
  fireEvent.change(expression, { target: { value: '엉덩이둘레 / 2' } });
  fireEvent.keyDown(expression, { key: 'Enter', isComposing: true });
  fireEvent.keyDown(expression, { key: 'Enter', isComposing: false });

  expect(result.textContent).toBe('260 mm');
  expect(undo.disabled).toBe(true);
  expect(within(board).getByRole('button', { name: /^앞판 엉덩이 옆점.*X 260\.0 mm/ })).toBeTruthy();

  fireEvent.compositionEnd(expression);
  expect(result.textContent).toBe('260 mm');
  fireEvent.keyDown(expression, { key: 'Enter', isComposing: false });

  expect(result.textContent).toBe('480 mm');
  expect(within(board).getByRole('button', { name: /^앞판 엉덩이 옆점.*X 480\.0 mm/ })).toBeTruthy();
  expect(undo.disabled).toBe(false);
});
