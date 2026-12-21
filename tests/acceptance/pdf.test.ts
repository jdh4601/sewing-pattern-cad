import { PDFDocument, concatTransformationMatrix, lineTo, moveTo, popGraphicsState, pushGraphicsState, stroke } from 'pdf-lib';
import { expect, it } from 'vitest';
import { evaluateDocument } from '../../src/core/evaluate';
import { createSquareDocument } from '../../src/model/samples';
import { readPdfGeometry } from '../support/pdfGeometry';
import { referenceBezierPoint } from '../support/referenceSpline';
import { marks, pdf, tiles } from './coreContracts';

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
    curves: [],
    clips: [],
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
});

function expectLength(lengths: readonly number[], millimetres: number, count = 1) {
  expect(lengths.filter((length) => Math.abs(length - millimetres) <= 0.01)).toHaveLength(count);
}

it.skipIf(!pdf)('preserves 1:1 geometry and both 100 mm check lines in the exported single page', async () => {
  if (!pdf) throw new Error('Missing PDF writer');
  const document = rectangle(140, 120);
  const result = await pdf.writeSinglePagePdf(document, evaluateDocument(document), { pieceIds: ['square'] });
  if (!result.ok) throw new Error(result.error.message);
  const pages = await readPdfGeometry(result.value);
  expect(pages).toHaveLength(1);
  const page = pages[0];
  if (!page) throw new Error('Missing PDF page');
  expect(page.width).toBeCloseTo(186 * pointsPerMm, 4);
  expect(page.height).toBeCloseTo(174 * pointsPerMm, 4);
  const lengths = axisLengths(page.lines);
  expectLength(lengths.horizontal, 140, 2);
  expectLength(lengths.vertical, 120, 2);
  expectLength(lengths.horizontal, 100);
  expectLength(lengths.vertical, 100);
});
it.skipIf(!tiles || !marks)('covers a curve across A4 seams with 10 mm overlap and shared marks', () => {
  if (!tiles || !marks) throw new Error('Missing A4 tile planning');
  const bounds = { x: -25, y: 40, width: 310, height: 420 };
  const windows = tiles.tileA4(bounds);
  expect(windows.map(({ page, row, column }) => [page, row, column])).toEqual([
    [1, 0, 0], [2, 0, 1], [3, 1, 0], [4, 1, 1],
  ]);
  const [topLeft, topRight, bottomLeft, bottomRight] = windows;
  if (!topLeft || !topRight || !bottomLeft || !bottomRight) throw new Error('Missing A4 tile');
  for (const [left, right] of [[topLeft, topRight], [bottomLeft, bottomRight]] as const) {
    expect(left.x + left.width - right.x).toBeCloseTo(10, 5);
    expect(left.y).toBe(right.y);
    expect(left.height).toBe(right.height);
    const shared = marks.alignmentMarks(left).filter(({ x }) => x > right.x && x < left.x + left.width);
    expect(shared).toHaveLength(2);
    expect(marks.alignmentMarks(right)).toEqual(expect.arrayContaining(shared));
  }
  for (const [top, bottom] of [[topLeft, bottomLeft], [topRight, bottomRight]] as const) {
    expect(top.y + top.height - bottom.y).toBeCloseTo(10, 5);
    expect(top.x).toBe(bottom.x);
    expect(top.width).toBe(bottom.width);
    const shared = marks.alignmentMarks(top).filter(({ y }) => y > bottom.y && y < top.y + top.height);
    expect(shared).toHaveLength(2);
    expect(marks.alignmentMarks(bottom)).toEqual(expect.arrayContaining(shared));
  }
  expect(topLeft.x).toBeLessThanOrEqual(bounds.x);
  expect(topLeft.y).toBeLessThanOrEqual(bounds.y);
  expect(bottomRight.x + bottomRight.width).toBeGreaterThanOrEqual(bounds.x + bounds.width);
  expect(bottomRight.y + bottomRight.height).toBeGreaterThanOrEqual(bounds.y + bounds.height);

  const crossing = {
    p0: { x: -25, y: 40 }, c1: { x: -12, y: 200 },
    c2: { x: 200, y: 330 }, p3: { x: 285, y: 460 },
  };
  const pagesWithCurve = new Set<number>();
  for (let index = 0; index <= 1024; index++) {
    const { x, y } = referenceBezierPoint(crossing, index / 1024);
    const covering = windows.filter((tile) =>
      x >= tile.x && y >= tile.y && x <= tile.x + tile.width && y <= tile.y + tile.height);
    expect(covering.length).toBeGreaterThan(0);
    for (const tile of covering) pagesWithCurve.add(tile.page);
  }
  expect(pagesWithCurve).toContain(1);
  expect(pagesWithCurve).toContain(4);
  expect(pagesWithCurve.size).toBeGreaterThanOrEqual(3);
});

it.skipIf(!pdf)('exports 1:1 A4 pages with printable clips that reassemble the crossing curve', async () => {
  if (!pdf) throw new Error('Missing PDF writer');
  const document = rectangle(310, 420);
  document.points.push({
    id: 'curve-mid', pieceId: 'square',
    x: { kind: 'free', value: 145 }, y: { kind: 'free', value: 210 },
  });
  document.segments.push({
    id: 'curve-guide', pieceId: 'square', kind: 'spline', role: 'guide',
    pointIds: ['p1', 'curve-mid', 'p3'],
  });
  const result = await pdf.writeTiledA4Pdf(document, evaluateDocument(document), { pieceIds: ['square'] });
  if (!result.ok) throw new Error(result.error.message);
  const pages = await readPdfGeometry(result.value);
  expect(pages).toHaveLength(4);
  const referenceCurves = pages[0]?.curves;
  const anchor = referenceCurves?.[0]?.p0;
  if (!referenceCurves || !anchor) throw new Error('Missing guide on the first tile');

  const clips = pages.map((page) => {
    expect(page.width).toBeCloseTo(210 * pointsPerMm, 4);
    expect(page.height).toBeCloseTo(297 * pointsPerMm, 4);
    expect(page.curves).toHaveLength(2);
    expect(page.clips).toHaveLength(1);
    expectLength(axisLengths(page.lines).horizontal, 100);
    expectLength(axisLengths(page.lines).vertical, 100);
    const first = page.curves[0], clip = page.clips[0];
    if (!first || !clip) throw new Error('Missing curve or printable clip');
    const dx = anchor.x - first.p0.x, dy = anchor.y - first.p0.y;
    for (const [index, curve] of page.curves.entries()) {
      const expected = referenceCurves[index];
      if (!expected) throw new Error('Unexpected guide path');
      for (const control of ['p0', 'c1', 'c2', 'p3'] as const) {
        expect(curve[control].x + dx).toBeCloseTo(expected[control].x, 5);
        expect(curve[control].y + dy).toBeCloseTo(expected[control].y, 5);
      }
    }
    return {
      left: clip.min.x + dx, right: clip.max.x + dx,
      bottom: clip.min.y + dy, top: clip.max.y + dy,
    };
  });
  const [topLeft, topRight, bottomLeft, bottomRight] = clips;
  if (!topLeft || !topRight || !bottomLeft || !bottomRight) throw new Error('Missing A4 tile');
  expect((topLeft.right - topRight.left) / pointsPerMm).toBeCloseTo(10, 5);
  expect((bottomLeft.right - bottomRight.left) / pointsPerMm).toBeCloseTo(10, 5);
  expect((bottomLeft.top - topLeft.bottom) / pointsPerMm).toBeCloseTo(10, 5);
  expect((bottomRight.top - topRight.bottom) / pointsPerMm).toBeCloseTo(10, 5);
  const last = referenceCurves.at(-1)?.p3;
  if (!last) throw new Error('Missing curve end');
  expect((last.x - anchor.x) / pointsPerMm).toBeCloseTo(310, 5);
  expect((anchor.y - last.y) / pointsPerMm).toBeCloseTo(420, 5);
  for (const curve of referenceCurves) {
    for (let index = 0; index <= 512; index++) {
      const { x, y } = referenceBezierPoint(curve, index / 512);
      expect(clips.some(({ left, right, bottom, top }) =>
        x >= left && x <= right && y >= bottom && y <= top)).toBe(true);
    }
  }
});
