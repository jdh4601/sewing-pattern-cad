import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { Welcome } from './Welcome';

describe('Task 21: Welcome first-run walkthrough of PRD §2 scenario', () => {
  it('walksThrough_260to265to275Scenario_andStartsPracticeOrBlank', () => {
    const onStartPractice = vi.fn();
    const onStartBlank = vi.fn();
    const onClose = vi.fn();

    render(
      <Welcome
        onStartPractice={onStartPractice}
        onStartBlank={onStartBlank}
        onClose={onClose}
      />,
    );

    expect(screen.getByRole('dialog', { name: 'sewing-pattern-cad 시작 안내' })).toBeTruthy();
    expect(screen.getByText(/260 mm/)).toBeTruthy();
    expect(screen.getByText(/265 mm/)).toBeTruthy();
    expect(screen.getByText(/275 mm/)).toBeTruthy();
    expect(screen.getByText(/외부로 전송하지 않습니다/)).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: '연습 패턴으로 시작하기' }));
    expect(onStartPractice).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole('button', { name: '빈 도면으로 시작하기' }));
    expect(onStartBlank).toHaveBeenCalledTimes(1);
  });
});
