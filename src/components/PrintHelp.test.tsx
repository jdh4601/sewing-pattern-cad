import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { PrintHelp } from './PrintHelp';

describe('Task 18: PrintHelp 100% scale guide and physical measurement verification', () => {
  it('explains_100PercentPrintSetting_andEvaluatesMeasured100mmCheckLines', () => {
    render(<PrintHelp onClose={vi.fn()} />);

    expect(screen.getByRole('dialog', { name: '실물 크기 인쇄 안내' })).toBeTruthy();
    expect(screen.getAllByText(/100%/).length).toBeGreaterThan(0);
    expect(screen.getByText(/실측 미검증/)).toBeTruthy();

    fireEvent.change(screen.getByLabelText('가로 기준선 실측값 (mm)'), {
      target: { value: '100.2' },
    });
    fireEvent.change(screen.getByLabelText('세로 기준선 실측값 (mm)'), {
      target: { value: '99.8' },
    });
    expect(screen.getByText(/실측 합격/)).toBeTruthy();

    fireEvent.change(screen.getByLabelText('가로 기준선 실측값 (mm)'), {
      target: { value: '97.0' },
    });
    expect(screen.getByText(/허용 오차 초과/)).toBeTruthy();
  });
});
