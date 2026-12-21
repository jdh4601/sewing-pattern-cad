import type { Vec2 } from '../model/document';
import type { DocBounds } from './viewport';

const CIRCLED_DIGITS = ['①', '②', '③', '④', '⑤', '⑥', '⑦', '⑧', '⑨', '⑩'] as const;

export function circledNumber(index: number): string {
  return CIRCLED_DIGITS[index] ?? `(${index + 1})`;
}

export function beginLasso(startDoc: Vec2): Vec2[] {
  return [{ x: startDoc.x, y: startDoc.y }];
}

export function appendLassoPoint(
  path: readonly Vec2[],
  nextDoc: Vec2,
  minStepMm = 1.5,
): Vec2[] {
  const last = path[path.length - 1];
  if (last && Math.hypot(nextDoc.x - last.x, nextDoc.y - last.y) < minStepMm) {
    return [...path];
  }
  return [...path, { x: nextDoc.x, y: nextDoc.y }];
}

export function computeLassoBounds(path: readonly Vec2[]): DocBounds {
  if (path.length === 0) {
    return { minX: 0, minY: 0, maxX: 0, maxY: 0 };
  }
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const pt of path) {
    minX = Math.min(minX, pt.x);
    minY = Math.min(minY, pt.y);
    maxX = Math.max(maxX, pt.x);
    maxY = Math.max(maxY, pt.y);
  }
  return { minX, minY, maxX, maxY };
}

/** Right-middle anchor of the lasso in sheet mm. */
export function lassoBubbleAnchor(path: readonly Vec2[]): Vec2 {
  const bounds = computeLassoBounds(path);
  return {
    x: bounds.maxX,
    y: (bounds.minY + bounds.maxY) / 2,
  };
}

export function lassoPathToSvgD(path: readonly Vec2[], closed: boolean): string {
  if (path.length === 0) return '';
  const first = path[0]!;
  const body = path
    .slice(1)
    .map((pt) => `L ${pt.x} ${pt.y}`)
    .join(' ');
  const base = body ? `M ${first.x} ${first.y} ${body}` : `M ${first.x} ${first.y}`;
  return closed && path.length >= 3 ? `${base} Z` : base;
}

/** Quadratic midpoint-smoothed SVG path for fluid pen drawing in sheet mm. */
export function lassoPathToSmoothSvgD(path: readonly Vec2[], closed: boolean): string {
  if (path.length === 0) return '';
  if (path.length < 3) return lassoPathToSvgD(path, closed);

  const mid = (a: Vec2, b: Vec2): Vec2 => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });

  if (closed) {
    const start = mid(path[path.length - 1]!, path[0]!);
    const parts = [`M ${start.x} ${start.y}`];
    for (let i = 0; i < path.length; i += 1) {
      const curr = path[i]!;
      const next = path[(i + 1) % path.length]!;
      const m = mid(curr, next);
      parts.push(`Q ${curr.x} ${curr.y} ${m.x} ${m.y}`);
    }
    parts.push('Z');
    return parts.join(' ');
  }

  const first = path[0]!;
  const parts = [`M ${first.x} ${first.y}`];
  for (let i = 1; i < path.length - 1; i += 1) {
    const curr = path[i]!;
    const next = path[i + 1]!;
    const m = mid(curr, next);
    parts.push(`Q ${curr.x} ${curr.y} ${m.x} ${m.y}`);
  }
  const last = path[path.length - 1]!;
  parts.push(`L ${last.x} ${last.y}`);
  return parts.join(' ');
}

export interface ScreenBox {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
}

/**
 * Places the bubble adjacent to the lasso circle in screen pixels without covering it,
 * clamping strictly inside the board viewport.
 */
export function computeBubblePosition(
  circleScreen: ScreenBox,
  boardSize: { width: number; height: number },
  bubbleSize: { width: number; height: number },
  gap = 14,
  margin = 12,
): { left: number; top: number } {
  const clampX = (x: number) =>
    Math.max(margin, Math.min(Math.max(margin, boardSize.width - bubbleSize.width - margin), x));
  const clampY = (y: number) =>
    Math.max(margin, Math.min(Math.max(margin, boardSize.height - bubbleSize.height - margin), y));

  const centerY = (circleScreen.minY + circleScreen.maxY) / 2 - bubbleSize.height / 2;
  const centerX = (circleScreen.minX + circleScreen.maxX) / 2 - bubbleSize.width / 2;

  if (circleScreen.maxX + gap + bubbleSize.width <= boardSize.width - margin) {
    return { left: Math.round(circleScreen.maxX + gap), top: Math.round(clampY(centerY)) };
  }
  if (circleScreen.minX - gap - bubbleSize.width >= margin) {
    return {
      left: Math.round(circleScreen.minX - gap - bubbleSize.width),
      top: Math.round(clampY(centerY)),
    };
  }
  if (circleScreen.maxY + gap + bubbleSize.height <= boardSize.height - margin) {
    return { left: Math.round(clampX(centerX)), top: Math.round(circleScreen.maxY + gap) };
  }
  if (circleScreen.minY - gap - bubbleSize.height >= margin) {
    return {
      left: Math.round(clampX(centerX)),
      top: Math.round(circleScreen.minY - gap - bubbleSize.height),
    };
  }
  return { left: Math.round(clampX(circleScreen.maxX + gap)), top: Math.round(clampY(centerY)) };
}
