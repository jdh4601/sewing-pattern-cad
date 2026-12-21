import { fireEvent, render, screen } from '@testing-library/react';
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

  it('fits_allPiecesOfPracticeSkirt_intoViewBoxWhenOpened', () => {
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: '연습 패턴 (치마)' }));

    const svg = screen.getByRole('img', { name: '패턴 작업 영역' });
    const [vx, vy, vw, vh] = (svg.getAttribute('viewBox') ?? '').split(' ').map(Number);

    expect(vx).toBeLessThanOrEqual(0);
    expect(vy).toBeLessThanOrEqual(0);
    // Front piece spans x: 0..275, Back piece placed at x: 340 spans 340..615, both y: 0..608
    expect(vx! + vw!).toBeGreaterThanOrEqual(615);
    expect(vy! + vh!).toBeGreaterThanOrEqual(608);
  });

  it('groups_topbarControls_forCleanResponsiveWrapping', () => {
    const { container } = render(<App />);
    const topbar = screen.getByRole('banner', { name: '상단 도구 모음' });
    expect(topbar.querySelector('.topbar-brand')).toBeTruthy();
    expect(topbar.querySelector('.topbar-actions')).toBeTruthy();
    expect(container.querySelectorAll('.topbar-group').length).toBeGreaterThanOrEqual(4);
  });
});
