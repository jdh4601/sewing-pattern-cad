import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { App } from '../App';

describe('Task 01: 100 mm square board and rulers', () => {
  it('renders_100mmSquare_withMmViewBoxAndRulers', () => {
    render(<App />);

    const svg = screen.getByRole('img', { name: '패턴 작업 영역' });
    expect(svg.getAttribute('viewBox')).toBeTruthy();

    const segments = svg.querySelectorAll('[data-segment-id]');
    expect(segments).toHaveLength(4);

    const points = svg.querySelectorAll('[data-point-id]');
    expect(points).toHaveLength(4);

    const p1 = svg.querySelector('[data-point-id="p1"]');
    const p3 = svg.querySelector('[data-point-id="p3"]');
    expect(p1?.getAttribute('data-doc-x')).toBe('0');
    expect(p1?.getAttribute('data-doc-y')).toBe('0');
    expect(p3?.getAttribute('data-doc-x')).toBe('100');
    expect(p3?.getAttribute('data-doc-y')).toBe('100');

    expect(screen.getByLabelText('가로 눈금자')).toBeTruthy();
    expect(screen.getByLabelText('세로 눈금자')).toBeTruthy();
  });

  it('displays_mmUnitAndDocumentTitle_inKorean', () => {
    render(<App />);
    expect(screen.getByText('100 mm 사각형')).toBeTruthy();
    expect(screen.getAllByText(/mm/).length).toBeGreaterThan(0);
  });
});
