import { PDFDocument, rgb, StandardFonts } from 'pdf-lib';

import type {
  DocumentError,
  EvaluatedDocument,
  GeometryError,
  Id,
  PatternDocument,
  Result,
  Segment,
  Vec2,
} from '../../model/document';
import { GeometryErrorCode, SegmentKind } from '../../model/document';
import { flattenCurvesWorkaround, interpolateSplineWorkaround } from './splineWorkaround';

export interface ExportReadiness {
  ok: boolean;
  reasons: string[];
}

export interface PdfExportOptions {
  pieceIds: readonly Id[];
  mode: 'single' | 'a4-tiled';
  includeCheckLines: boolean;
}

const MM_TO_PT = 72 / 25.4;
const A4_WIDTH_MM = 210;
const A4_HEIGHT_MM = 297;
const TILE_MARGIN_MM = 12;
const TILE_OVERLAP_MM = 10;

export function checkExportReadinessWorkaround(
  document: PatternDocument,
  evaluated: EvaluatedDocument,
  pieceErrors: readonly DocumentError[],
  pieceIds: readonly Id[],
): ExportReadiness {
  const reasons: string[] = [];
  if (pieceIds.length === 0) {
    reasons.push('내보낼 조각을 하나 이상 선택하세요.');
  }
  if (evaluated.errors.length > 0) {
    reasons.push(`수식 오류가 ${evaluated.errors.length}건 있어 완성 도면 출력을 차단했습니다.`);
  }
  const selectedSet = new Set(pieceIds);
  const blockedPieces = new Set<string>();
  for (const err of pieceErrors) {
    if (err.field.kind === 'piece' && selectedSet.has(err.field.id)) {
      const piece = document.pieces.find((p) => p.id === err.field.id);
      blockedPieces.add(piece?.name ?? err.field.id);
    }
  }
  if (blockedPieces.size > 0) {
    reasons.push(
      `외곽선 오류가 있는 조각(${[...blockedPieces].join(', ')})은 완성 도면으로 출력할 수 없습니다.`,
    );
  }
  return { ok: reasons.length === 0, reasons };
}

function collectSelectedPolylines(
  document: PatternDocument,
  evaluated: EvaluatedDocument,
  pieceIds: readonly Id[],
): { polylines: Array<{ pts: Vec2[]; role: Segment['role'] }>; bounds: { minX: number; minY: number; maxX: number; maxY: number } } {
  const selectedSet = new Set(pieceIds);
  const pieceById = new Map(document.pieces.map((p) => [p.id, p]));
  const polylines: Array<{ pts: Vec2[]; role: Segment['role'] }> = [];
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;

  for (const seg of document.segments) {
    if (!selectedSet.has(seg.pieceId)) continue;
    const piece = pieceById.get(seg.pieceId);
    if (!piece) continue;
    const rawPts: Vec2[] = [];
    for (const id of seg.pointIds) {
      const resolved = evaluated.points.get(id);
      if (!resolved) continue;
      rawPts.push({ x: piece.placement.x + resolved.x.value, y: piece.placement.y + resolved.y.value });
    }
    if (rawPts.length < 2) continue;
    let pts = rawPts;
    if (seg.kind === SegmentKind.Spline) {
      const spline = interpolateSplineWorkaround(rawPts);
      if (spline.ok) {
        pts = flattenCurvesWorkaround(spline.value, 0.15);
      }
    }
    for (const p of pts) {
      minX = Math.min(minX, p.x);
      minY = Math.min(minY, p.y);
      maxX = Math.max(maxX, p.x);
      maxY = Math.max(maxY, p.y);
    }
    polylines.push({ pts, role: seg.role });
  }

  if (!Number.isFinite(minX)) {
    minX = 0;
    minY = 0;
    maxX = 100;
    maxY = 100;
  }
  return { polylines, bounds: { minX, minY, maxX, maxY } };
}

function drawPolylinesOnPage(
  page: ReturnType<PDFDocument['addPage']>,
  polylines: ReadonlyArray<{ pts: Vec2[]; role: Segment['role'] }>,
  offsetXMm: number,
  offsetYMm: number,
  pageHeightMm: number,
): void {
  const toPdf = (pt: Vec2) => ({
    x: (pt.x - offsetXMm) * MM_TO_PT,
    y: (pageHeightMm - (pt.y - offsetYMm)) * MM_TO_PT,
  });

  for (const poly of polylines) {
    const color =
      poly.role === 'centerline'
        ? rgb(0.11, 0.36, 0.55)
        : poly.role === 'guide'
          ? rgb(0.45, 0.5, 0.58)
          : rgb(0.1, 0.12, 0.16);
    const thickness = poly.role === 'outline' ? 1.1 : 0.7;
    for (let i = 0; i < poly.pts.length - 1; i += 1) {
      const start = toPdf(poly.pts[i]!);
      const end = toPdf(poly.pts[i + 1]!);
      page.drawLine({ start, end, thickness, color });
    }
  }
}

function drawCheckLines(
  page: ReturnType<PDFDocument['addPage']>,
  xMm: number,
  yMm: number,
  pageHeightMm: number,
  font: Awaited<ReturnType<PDFDocument['embedFont']>>,
): void {
  const yTop = pageHeightMm - yMm;
  page.drawLine({
    start: { x: xMm * MM_TO_PT, y: yTop * MM_TO_PT },
    end: { x: (xMm + 100) * MM_TO_PT, y: yTop * MM_TO_PT },
    thickness: 1.2,
    color: rgb(0.75, 0.15, 0.15),
  });
  page.drawLine({
    start: { x: xMm * MM_TO_PT, y: yTop * MM_TO_PT },
    end: { x: xMm * MM_TO_PT, y: (yTop - 100) * MM_TO_PT },
    thickness: 1.2,
    color: rgb(0.75, 0.15, 0.15),
  });
  page.drawText('100 mm x 100 mm scale check (print at 100%)', {
    x: (xMm + 3) * MM_TO_PT,
    y: (yTop - 5) * MM_TO_PT,
    size: 8,
    font,
    color: rgb(0.75, 0.15, 0.15),
  });
}

export async function writePdfWorkaround(
  document: PatternDocument,
  evaluated: EvaluatedDocument,
  options: PdfExportOptions,
): Promise<Result<Uint8Array, GeometryError>> {
  try {
    const pdf = await PDFDocument.create();
    const font = await pdf.embedFont(StandardFonts.Helvetica);
    const { polylines, bounds } = collectSelectedPolylines(document, evaluated, options.pieceIds);
    const seamNote = document.meta.seamAllowanceIncluded
      ? 'Seam allowance included'
      : 'No seam allowance (pattern net line)';
    const practiceNote = document.meta.practiceOnly ? ' | Practice pattern' : '';
    const pieceIdsText = options.pieceIds.join(', ');

    if (options.mode === 'single') {
      const margin = 25;
      const widthMm = Math.max(150, bounds.maxX - bounds.minX + margin * 2);
      const heightMm = Math.max(150, bounds.maxY - bounds.minY + margin * 2 + 15);
      const page = pdf.addPage([widthMm * MM_TO_PT, heightMm * MM_TO_PT]);

      drawPolylinesOnPage(page, polylines, bounds.minX - margin, bounds.minY - margin - 12, heightMm);
      if (options.includeCheckLines) {
        drawCheckLines(page, margin, 14, heightMm, font);
      }
      page.drawText(`pattern-cad 1:1 | Pieces: ${pieceIdsText} | ${seamNote}${practiceNote}`, {
        x: margin * MM_TO_PT,
        y: 8 * MM_TO_PT,
        size: 9,
        font,
        color: rgb(0.2, 0.2, 0.25),
      });
    } else {
      const usableW = A4_WIDTH_MM - TILE_MARGIN_MM * 2;
      const usableH = A4_HEIGHT_MM - TILE_MARGIN_MM * 2;
      const stepX = usableW - TILE_OVERLAP_MM;
      const stepY = usableH - TILE_OVERLAP_MM;
      const totalW = Math.max(10, bounds.maxX - bounds.minX + 20);
      const totalH = Math.max(10, bounds.maxY - bounds.minY + 20);
      const cols = Math.max(1, Math.ceil(totalW / stepX));
      const rows = Math.max(1, Math.ceil(totalH / stepY));
      const totalPages = cols * rows;

      for (let row = 0; row < rows; row += 1) {
        for (let col = 0; col < cols; col += 1) {
          const page = pdf.addPage([A4_WIDTH_MM * MM_TO_PT, A4_HEIGHT_MM * MM_TO_PT]);
          const tileOriginX = bounds.minX - 10 + col * stepX - TILE_MARGIN_MM;
          const tileOriginY = bounds.minY - 10 + row * stepY - TILE_MARGIN_MM;

          drawPolylinesOnPage(page, polylines, tileOriginX, tileOriginY, A4_HEIGHT_MM);

          // Alignment cross marks (+) at all four printable corners
          const corners: Vec2[] = [
            { x: TILE_MARGIN_MM, y: TILE_MARGIN_MM },
            { x: A4_WIDTH_MM - TILE_MARGIN_MM, y: TILE_MARGIN_MM },
            { x: TILE_MARGIN_MM, y: A4_HEIGHT_MM - TILE_MARGIN_MM },
            { x: A4_WIDTH_MM - TILE_MARGIN_MM, y: A4_HEIGHT_MM - TILE_MARGIN_MM },
          ];
          for (const c of corners) {
            const cx = c.x * MM_TO_PT;
            const cy = (A4_HEIGHT_MM - c.y) * MM_TO_PT;
            const arm = 3.5 * MM_TO_PT;
            page.drawLine({ start: { x: cx - arm, y: cy }, end: { x: cx + arm, y: cy }, thickness: 0.6, color: rgb(0.3, 0.3, 0.3) });
            page.drawLine({ start: { x: cx, y: cy - arm }, end: { x: cx, y: cy + arm }, thickness: 0.6, color: rgb(0.3, 0.3, 0.3) });
          }

          if (options.includeCheckLines && row === 0 && col === 0) {
            drawCheckLines(page, TILE_MARGIN_MM + 4, TILE_MARGIN_MM + 10, A4_HEIGHT_MM, font);
          }

          const pageNum = row * cols + col + 1;
          page.drawText(
            `A4 Tile R${row + 1}-C${col + 1} (${pageNum}/${totalPages}) | Overlap 10mm | ${seamNote}${practiceNote}`,
            {
              x: TILE_MARGIN_MM * MM_TO_PT,
              y: 6 * MM_TO_PT,
              size: 7.5,
              font,
              color: rgb(0.25, 0.25, 0.3),
            },
          );
        }
      }
    }

    const bytes = await pdf.save();
    return { ok: true, value: bytes };
  } catch {
    return {
      ok: false,
      error: {
        code: GeometryErrorCode.MissingReference,
        message: 'PDF 생성 중 오류가 발생했습니다.',
      },
    };
  }
}
