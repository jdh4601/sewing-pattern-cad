import type { Vec2 } from '../model/document';
import { OVERLAP, type Tile } from './tiles';

/** Neighbours print the same pair of crosses down the centre of their overlap. */
export function alignmentMarks(tile: Tile): Vec2[] {
  const { x, y, width, height, row, column, rows, columns } = tile;
  const marks: Vec2[] = [];
  for (const fraction of [0.25, 0.75]) {
    const u = x + width * fraction, v = y + height * fraction;
    if (column > 0) marks.push({ x: x + OVERLAP / 2, y: v });
    if (column + 1 < columns) marks.push({ x: x + width - OVERLAP / 2, y: v });
    if (row > 0) marks.push({ x: u, y: y + OVERLAP / 2 });
    if (row + 1 < rows) marks.push({ x: u, y: y + height - OVERLAP / 2 });
  }
  return marks;
}

/** Page-local mm measured from the top left. */
export function checkLines(width: number, height: number) {
  const x = width - 10, y = height - 10;
  return [
    { a: { x: 18, y }, b: { x: 118, y } },
    { a: { x, y: 20 }, b: { x, y: 120 } },
  ];
}
