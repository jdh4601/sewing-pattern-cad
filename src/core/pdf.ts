import { embedSubset } from './pdfFont';
import {
  PDFDocument, StandardFonts, clip, endPath, rectangle, appendBezierCurve, lineTo, moveTo, popGraphicsState, pushGraphicsState,
  setDashPattern, setLineWidth, stroke, type PDFPage,
} from 'pdf-lib';
import type {
  EvaluatedDocument, Id, PatternDocument, Result, Vec2, Segment,
} from '../model/document';
import { evaluateDocument } from './evaluate';
import { prepareExport, type ExportError, type ExportPiece } from './exportCheck';
import { label, type Lettering } from './labels';
import { alignmentMarks, checkLines } from './marks';
import { segmentPoints } from './segment';
import { interpolateSpline } from './spline';
import { A4, tileA4, type Tile, MARGIN_X, MARGIN_Y, type Bounds } from './tiles';

export interface PdfOptions {
  pieceIds: readonly Id[];
  fontBytes?: Uint8Array;
}

export const mmToPt = (mm: number) => mm * 72 / 25.4;

function extents({ loop, lines, piece }: ExportPiece): Bounds {
  let x = Infinity, y = Infinity, right = -Infinity, bottom = -Infinity;
  for (const path of [loop, ...lines.map(l => l.points)]) {
    for (const p of path) {
      x = Math.min(x, p.x);
      y = Math.min(y, p.y);
      right = Math.max(right, p.x);
      bottom = Math.max(bottom, p.y);
    }
  }
  return { x: x + piece.placement.x, y: y + piece.placement.y, width: right - x, height: bottom - y };
}

/** Include room for piece names above the drawing and a small stroke margin. */
export function printBounds(pieces: readonly ExportPiece[]): Bounds {
  const boxes = pieces.map(extents);
  const x = Math.min(...boxes.map(b => b.x)) - 5, y = Math.min(...boxes.map(b => b.y)) - 9;
  const right = Math.max(...boxes.map(b => b.x + b.width)) + 5;
  const bottom = Math.max(...boxes.map(b => b.y + b.height)) + 5;
  return { x, y, width: Math.max(110, right - x), height: Math.max(110, bottom - y) };
}

function drawSegment(page: PDFPage, segment: Segment, evaluated: EvaluatedDocument, map: (p: Vec2) => [number,number]) {
  const points = segmentPoints(segment, evaluated);
  if (!points.ok) throw Error(points.error.message);
  const [a, b] = points.value;
  page.pushOperators(pushGraphicsState(), setLineWidth(mmToPt(segment.role === 'outline' ? 0.3 : 0.18)));
  if (segment.role === 'guide') page.pushOperators(setDashPattern([4, 3], 0));
  if (segment.role === 'centerline') page.pushOperators(setDashPattern([12, 3, 2, 3], 0));
  page.pushOperators(moveTo(...map(a!)));
  if (segment.kind === 'line') page.pushOperators(lineTo(...map(b!)));
  else {
    const curves = interpolateSpline(points.value);
    if (!curves.ok) throw Error(curves.error.message);
    for (const { c1, c2, p3 } of curves.value) {
      page.pushOperators(appendBezierCurve(...map(c1), ...map(c2), ...map(p3)));
    }
  }
  page.pushOperators(stroke(), popGraphicsState());
}

interface Drawing {
  doc: PatternDocument;
  evaluated: EvaluatedDocument;
  pieces: ExportPiece[];
  lettering: Lettering;
}

function drawPieces(page: PDFPage, drawing: Drawing, window: Bounds) {
  const { doc, evaluated, pieces, lettering } = drawing;
  for (const item of pieces) {
    const box = extents(item);
    const { id, placement, outline, name } = item.piece;
    const map = (p: Vec2): [number,number] => [
      mmToPt(MARGIN_X + p.x + placement.x - window.x),
      page.getHeight() - mmToPt(MARGIN_Y + p.y + placement.y - window.y),
    ];
    const border = new Set(outline.map(step => step.segmentId));
    for (const segment of doc.segments) {
      if (segment.pieceId !== id || (segment.role === 'outline' && !border.has(segment.id))) continue;
      drawSegment(page, segment, evaluated, map);
    }
    const x = mmToPt(MARGIN_X + box.x - window.x);
    const y = page.getHeight() - mmToPt(MARGIN_Y + box.y - window.y - 2);
    label(page, lettering, name, x, y, mmToPt(Math.min(130, box.width)));
  }
}

function pageInfo(page: PDFPage, { doc, lettering }: Drawing, width: number, height: number) {
  const practice = doc.meta.practiceOnly ? '연습용 / ' : '';
  const seam = doc.meta.seamAllowanceIncluded ? '시접 포함' : '시접 미포함';
  label(page, lettering, practice + seam, mmToPt(18), mmToPt(height - 13), mmToPt(80));
  label(page, lettering, '100 mm', mmToPt(60), mmToPt(12), mmToPt(30));
  for (const { a, b } of checkLines(width, height)) {
    page.pushOperators(setLineWidth(mmToPt(0.25)), moveTo(mmToPt(a.x), mmToPt(height - a.y)),
      lineTo(mmToPt(b.x), mmToPt(height - b.y)), stroke());
  }
}

async function fonts(pdf: PDFDocument, bytes?: Uint8Array): Promise<Result<Lettering, ExportError>> {
  try {
    const custom = bytes !== undefined;
    const font = custom ? await embedSubset(pdf, bytes) : await pdf.embedFont(StandardFonts.Helvetica);
    return { ok: true, value: { font, custom } };
  } catch (cause) {
    return { ok: false, error: { code: 'font-error', message: 'PDF 글꼴을 불러오지 못했습니다.', cause } };
  }
}

function singlePage(pdf: PDFDocument, drawing: Drawing, bounds: Bounds) {
  const width = bounds.width + 2 * MARGIN_X, height = bounds.height + 2 * MARGIN_Y;
  const page = pdf.addPage([mmToPt(width), mmToPt(height)]);
  drawPieces(page, drawing, bounds);
  pageInfo(page, drawing, width, height);
}


function registration(page: PDFPage, tile: Tile) {
  const arm = mmToPt(2.5);
  for (const mark of alignmentMarks(tile)) {
    const x = mmToPt(MARGIN_X + mark.x - tile.x);
    const y = mmToPt(A4.height - MARGIN_Y - mark.y + tile.y);
    page.pushOperators(setLineWidth(mmToPt(0.18)),
      moveTo(x - arm, y), lineTo(x + arm, y), moveTo(x, y - arm), lineTo(x, y + arm), stroke());
  }
}

function tiledPages(pdf: PDFDocument, drawing: Drawing, bounds: Bounds) {
  const tiles = tileA4(bounds);
  if (!tiles.length) throw Error('A4 분할 범위를 확인하세요.');
  for (const tile of tiles) {
    const page = pdf.addPage([mmToPt(A4.width), mmToPt(A4.height)]);
    page.pushOperators(pushGraphicsState(),
      rectangle(mmToPt(MARGIN_X), mmToPt(MARGIN_Y), mmToPt(tile.width), mmToPt(tile.height)), clip(), endPath());
    drawPieces(page, drawing, tile);
    page.pushOperators(popGraphicsState());
    registration(page, tile);
    pageInfo(page, drawing, A4.width, A4.height);
    const number = [tile.page, '/', tiles.length, '   R', tile.row + 1, ' C', tile.column + 1].join('');
    label(page, drawing.lettering, number, mmToPt(140), mmToPt(A4.height - 13), mmToPt(50));
  }
}

async function writePdf(
  render: typeof singlePage,
  doc: PatternDocument, evaluated: EvaluatedDocument, options: PdfOptions,
): Promise<Result<Uint8Array, ExportError>> {
  const selection = prepareExport(doc, evaluated, options.pieceIds);
  if (!selection.ok) return selection;
  try {
    const pdf = await PDFDocument.create();
    pdf.setTitle(doc.meta.title);
    const lettering = await fonts(pdf, options.fontBytes);
    if (!lettering.ok) return lettering;
    const drawing = { doc, evaluated: evaluateDocument(doc), pieces: selection.value, lettering: lettering.value };
    render(pdf, drawing, printBounds(selection.value));
    return { ok: true, value: await pdf.save() };
  } catch (cause) {
    return { ok: false, error: { code: 'pdf-error', message: 'PDF 생성에 실패했습니다. ' + String(cause), cause } };
  }
}

export function writeSinglePagePdf(doc: PatternDocument, evaluated: EvaluatedDocument, options: PdfOptions) {
  return writePdf(singlePage, doc, evaluated, options);
}

export function writeTiledA4Pdf(doc: PatternDocument, evaluated: EvaluatedDocument, options: PdfOptions) {
  return writePdf(tiledPages, doc, evaluated, options);
}
