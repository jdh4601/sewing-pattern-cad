import type { Vec2 } from '../model/document';

export interface Bounds extends Vec2 {
  width: number;
  height: number;
}

export interface Tile extends Bounds {
  page: number;
  row: number;
  column: number;
  rows: number;
  columns: number;
}

export const A4 = { width: 210, height: 297 } as const;
export const MARGIN_X = 18;
export const MARGIN_Y = 20;
export const OVERLAP = 10;

/** Each window is expressed in the same drawing coordinates as the placed pieces. */
export function tileA4(bounds: Bounds): Tile[] {
  const width = A4.width - 2 * MARGIN_X, height = A4.height - 2 * MARGIN_Y;
  const dx = width - OVERLAP, dy = height - OVERLAP;
  const columns = 1 + Math.ceil(Math.max(0, bounds.width - width) / dx);
  const rows = 1 + Math.ceil(Math.max(0, bounds.height - height) / dy);
  if (bounds.width <= 0 || bounds.height <= 0 || !(rows * columns <= 10000)) return [];
  return Array.from({ length: rows * columns }, (_, index) => {
    const row = Math.floor(index / columns), column = index % columns;
    return {
      x: bounds.x + column * dx, y: bounds.y + row * dy,
      width, height, page: index + 1, row, column, rows, columns,
    };
  });
}
