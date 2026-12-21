import { PDFDocument, concatTransformationMatrix, lineTo, moveTo, popGraphicsState, pushGraphicsState, stroke } from 'pdf-lib';
import { expect, it } from 'vitest';
import { createSquareDocument } from '../../src/model/samples';
import { readPdfGeometry } from '../support/pdfGeometry';

const pointsPerMm = 72 / 25.4;

function rectangle(width: number, height: number) {
  const document = createSquareDocument();
  document.meta.title = 'Scale check';
  const piece = document.pieces[0];
  if (!piece) throw new Error('Missing square');
  piece.name = 'Piece A';
  document.points = document.points.map((point, index) => ({
    ...point,
    x: { kind: 'free', value: index === 1 || index === 2 ? width : 0 },
    y: { kind: 'free', value: index >= 2 ? height : 0 },
  }));
  return document;
}

function axisLengths(lines: Awaited<ReturnType<typeof readPdfGeometry>>[number]['lines']) {
  const horizontal: number[] = [];
  const vertical: number[] = [];
  for (const { from, to } of lines) {
    const dx = Math.abs(to.x - from.x) / pointsPerMm;
    const dy = Math.abs(to.y - from.y) / pointsPerMm;
    if (dy < 0.001) horizontal.push(dx);
    if (dx < 0.001) vertical.push(dy);
  }
  return { horizontal, vertical };
}

it('measures PDF user-space scale and follows the graphics transform when reading lines', async () => {
  const sample = await PDFDocument.create();
  const page = sample.addPage([430, 360]);
  page.pushOperators(
    pushGraphicsState(), concatTransformationMatrix(2, 0, 0, 3, 20, 25),
    moveTo(1, 5), lineTo(21, 5), stroke(), popGraphicsState(),
  );
  page.drawLine({ start: { x: 10, y: 10 }, end: { x: 10, y: 44 } });
  const geometry = await readPdfGeometry(await sample.save());
  expect(geometry).toEqual([{
    width: 430,
    height: 360,
    lines: [
      { from: { x: 22, y: 40 }, to: { x: 62, y: 40 } },
      { from: { x: 10, y: 10 }, to: { x: 10, y: 44 } },
    ],
  }]);
  const decoded = geometry[0];
  if (!decoded) throw new Error('Missing scale page');
  expect(axisLengths(decoded.lines)).toEqual({
    horizontal: [40 / pointsPerMm], vertical: [34 / pointsPerMm],
  });
  expect(rectangle(140, 120).points[2]).toMatchObject({ x: { value: 140 }, y: { value: 120 } });
});

it.todo('preserves 1:1 geometry and 100 mm horizontal and vertical check lines in the exported single page');
it.todo('covers the pattern with A4 pages and 10 mm overlap in both directions');
