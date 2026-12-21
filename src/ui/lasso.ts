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

/** Right-middle anchor of the lasso in sheet mm so AssistBubble opens beside the yellow circle. */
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
