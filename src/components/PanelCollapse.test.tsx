import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { App } from '../App';
import { PANEL_LAYOUT_STORAGE_KEY } from '../ui/panelLayout';
import { WELCOME_DISMISSED_KEY } from './Welcome';

describe('Task 34c: collapsible left and right side panels', () => {
  beforeEach(() => {
    window.localStorage.clear();
    window.sessionStorage.clear();
    window.localStorage.setItem(WELCOME_DISMISSED_KEY, '1');
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it('collapses_andExpandsLeftAndRightPanels_withAccessibleLabelsAndChevrons', () => {
    const { container } = render(<App />);

    const leftToggle = screen.getByRole('button', { name: '왼쪽 패널 접기' });
    const rightToggle = screen.getByRole('button', { name: '오른쪽 패널 접기' });
    const body = container.querySelector('.editor-body');

    expect(leftToggle.getAttribute('aria-expanded')).toBe('true');
    expect(leftToggle.textContent?.trim()).toBe('‹');
    expect(rightToggle.getAttribute('aria-expanded')).toBe('true');
    expect(rightToggle.textContent?.trim()).toBe('›');
    expect(screen.getByRole('region', { name: '치수표' })).toBeTruthy();
    expect(screen.getByRole('heading', { name: '두 선 길이 비교' })).toBeTruthy();
    expect(body?.classList.contains('is-left-collapsed')).toBe(false);
    expect(body?.classList.contains('is-right-collapsed')).toBe(false);

    // Collapse left panel
    fireEvent.click(leftToggle);
    const leftExpand = screen.getByRole('button', { name: '왼쪽 패널 펼치기' });
    expect(leftExpand.getAttribute('aria-expanded')).toBe('false');
    expect(leftExpand.textContent?.trim()).toBe('›');
    expect(body?.classList.contains('is-left-collapsed')).toBe(true);
    expect(container.querySelector('.panel-left')?.classList.contains('is-collapsed')).toBe(true);
    expect(screen.queryByRole('region', { name: '치수표' })).toBeNull();

    // Collapse right panel
    fireEvent.click(rightToggle);
    const rightExpand = screen.getByRole('button', { name: '오른쪽 패널 펼치기' });
    expect(rightExpand.getAttribute('aria-expanded')).toBe('false');
    expect(rightExpand.textContent?.trim()).toBe('‹');
    expect(body?.classList.contains('is-right-collapsed')).toBe(true);
    expect(container.querySelector('.panel-right')?.classList.contains('is-collapsed')).toBe(true);
    expect(screen.queryByRole('heading', { name: '두 선 길이 비교' })).toBeNull();

    // Re-expand both panels
    fireEvent.click(leftExpand);
    fireEvent.click(rightExpand);
    expect(screen.getByRole('button', { name: '왼쪽 패널 접기' }).getAttribute('aria-expanded')).toBe('true');
    expect(screen.getByRole('button', { name: '오른쪽 패널 접기' }).getAttribute('aria-expanded')).toBe('true');
    expect(screen.getByRole('region', { name: '치수표' })).toBeTruthy();
    expect(screen.getByRole('heading', { name: '두 선 길이 비교' })).toBeTruthy();
  });

  it('persists_collapsedPanelStateInLocalStorage_acrossRemounts', () => {
    const first = render(<App />);
    fireEvent.click(screen.getByRole('button', { name: '왼쪽 패널 접기' }));
    expect(window.localStorage.getItem(PANEL_LAYOUT_STORAGE_KEY)).toBe(
      JSON.stringify({ leftCollapsed: true, rightCollapsed: false }),
    );
    first.unmount();

    const second = render(<App />);
    expect(screen.getByRole('button', { name: '왼쪽 패널 펼치기' })).toBeTruthy();
    expect(screen.getByRole('button', { name: '오른쪽 패널 접기' })).toBeTruthy();
    expect(second.container.querySelector('.editor-body')?.classList.contains('is-left-collapsed')).toBe(true);
    second.unmount();

    // Malformed localStorage value falls back safely to expanded
    window.localStorage.setItem(PANEL_LAYOUT_STORAGE_KEY, '{broken-json');
    render(<App />);
    expect(screen.getByRole('button', { name: '왼쪽 패널 접기' })).toBeTruthy();
    expect(screen.getByRole('button', { name: '오른쪽 패널 접기' })).toBeTruthy();
  });

  it('is_keyboardAccessible_andResizesRefitsCanvasOnCollapse', () => {
    const rectSpy = vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (
      this: HTMLElement,
    ) {
      if (this.classList.contains('board-shell')) {
        const body = this.closest('.editor-body');
        const leftCollapsed = body?.classList.contains('is-left-collapsed') ?? false;
        const rightCollapsed = body?.classList.contains('is-right-collapsed') ?? false;
        const width = 760 + (leftCollapsed ? 256 : 0) + (rightCollapsed ? 266 : 0);
        return {
          x: 0,
          y: 0,
          top: 0,
          left: 0,
          right: width,
          bottom: 520,
          width,
          height: 520,
          toJSON: () => ({}),
        } as DOMRect;
      }
      return {
        x: 0,
        y: 0,
        top: 0,
        left: 0,
        right: 0,
        bottom: 0,
        width: 0,
        height: 0,
        toJSON: () => ({}),
      } as DOMRect;
    });

    const { container } = render(<App />);
    const svgBefore = container.querySelector('.board-svg');
    const widthBefore = Number(svgBefore?.getAttribute('width'));
    const viewBoxBefore = svgBefore?.getAttribute('viewBox');
    expect(widthBefore).toBe(732);

    const leftToggle = screen.getByRole('button', { name: '왼쪽 패널 접기' });
    leftToggle.focus();
    expect(document.activeElement).toBe(leftToggle);
    expect(leftToggle.tagName).toBe('BUTTON');

    fireEvent.click(leftToggle);

    const svgAfterLeft = container.querySelector('.board-svg');
    const widthAfterLeft = Number(svgAfterLeft?.getAttribute('width'));
    const viewBoxAfterLeft = svgAfterLeft?.getAttribute('viewBox');
    expect(widthAfterLeft).toBe(988);
    expect(viewBoxAfterLeft).not.toBe(viewBoxBefore);

    fireEvent.click(screen.getByRole('button', { name: '오른쪽 패널 접기' }));
    const svgAfterBoth = container.querySelector('.board-svg');
    expect(Number(svgAfterBoth?.getAttribute('width'))).toBe(1254);

    rectSpy.mockRestore();
  });
});
