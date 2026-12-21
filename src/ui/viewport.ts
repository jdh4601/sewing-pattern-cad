import type { DisplayUnit, EvaluatedDocument, PatternDocument, Vec2 } from '../model/document';

export interface Viewport {
  /** Left edge of the board in document mm. */
  originX: number;
  /** Top edge of the board in document mm. */
  originY: number;
  /** Display scale: CSS pixels per millimetre. */
  pxPerMm: number;
}

export interface ViewBox {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface RulerTick {
  mm: number;
  major: boolean;
  label: string;
}

export const MIN_PX_PER_MM = 0.2;
export const MAX_PX_PER_MM = 40;

export const DEFAULT_VIEWPORT: Viewport = {
  originX: -40,
  originY: -30,
  pxPerMm: 2.5,
};

export function clampScale(pxPerMm: number): number {
  return Math.min(MAX_PX_PER_MM, Math.max(MIN_PX_PER_MM, pxPerMm));
}

export function computeViewBox(viewport: Viewport, widthPx: number, heightPx: number): ViewBox {
  const safeWidth = Math.max(1, widthPx);
  const safeHeight = Math.max(1, heightPx);
  return {
    x: viewport.originX,
    y: viewport.originY,
    width: safeWidth / viewport.pxPerMm,
    height: safeHeight / viewport.pxPerMm,
  };
}

export function docToScreen(point: Vec2, viewport: Viewport): Vec2 {
  return {
    x: (point.x - viewport.originX) * viewport.pxPerMm,
    y: (point.y - viewport.originY) * viewport.pxPerMm,
  };
}

export function screenToDoc(point: Vec2, viewport: Viewport): Vec2 {
  return {
    x: viewport.originX + point.x / viewport.pxPerMm,
    y: viewport.originY + point.y / viewport.pxPerMm,
  };
}

/** Shifts the viewport when dragging the canvas by (deltaPxX, deltaPxY) screen pixels. */
export function panViewport(viewport: Viewport, deltaPxX: number, deltaPxY: number): Viewport {
  return {
    ...viewport,
    originX: viewport.originX - deltaPxX / viewport.pxPerMm,
    originY: viewport.originY - deltaPxY / viewport.pxPerMm,
  };
}

/** Scales viewport by `factor` while keeping the document point under `anchorScreenPx` stationary. */
export function zoomViewportAt(
  viewport: Viewport,
  factor: number,
  anchorScreenPx: Vec2,
): Viewport {
  const nextScale = clampScale(viewport.pxPerMm * factor);
  const anchorDoc = screenToDoc(anchorScreenPx, viewport);
  return {
    pxPerMm: nextScale,
    originX: anchorDoc.x - anchorScreenPx.x / nextScale,
    originY: anchorDoc.y - anchorScreenPx.y / nextScale,
  };
}

export function zoomViewportCentered(
  viewport: Viewport,
  factor: number,
  widthPx: number,
  heightPx: number,
): Viewport {
  return zoomViewportAt(viewport, factor, { x: widthPx / 2, y: heightPx / 2 });
}

export interface DocBounds {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
}

export function computeDocumentBounds(
  document: PatternDocument,
  evaluated: EvaluatedDocument,
): DocBounds {
  const pieceById = new Map(document.pieces.map((p) => [p.id, p]));
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;

  for (const point of document.points) {
    const piece = pieceById.get(point.pieceId);
    const resolved = evaluated.points.get(point.id);
    if (!piece || !resolved) continue;
    const x = piece.placement.x + resolved.x.value;
    const y = piece.placement.y + resolved.y.value;
    minX = Math.min(minX, x);
    minY = Math.min(minY, y);
    maxX = Math.max(maxX, x);
    maxY = Math.max(maxY, y);
  }

  if (!Number.isFinite(minX)) {
    return { minX: 0, minY: 0, maxX: 200, maxY: 200 };
  }
  return { minX, minY, maxX, maxY };
}

export function fitBoundsInViewport(
  bounds: DocBounds,
  widthPx: number,
  heightPx: number,
  paddingPx = 48,
): Viewport {
  const spanX = Math.max(10, bounds.maxX - bounds.minX);
  const spanY = Math.max(10, bounds.maxY - bounds.minY);
  const availW = Math.max(60, widthPx - paddingPx * 2);
  const availH = Math.max(60, heightPx - paddingPx * 2);
  const pxPerMm = clampScale(Math.min(availW / spanX, availH / spanY));
  const centerX = (bounds.minX + bounds.maxX) / 2;
  const centerY = (bounds.minY + bounds.maxY) / 2;
  return {
    pxPerMm,
    originX: centerX - widthPx / (2 * pxPerMm),
    originY: centerY - heightPx / (2 * pxPerMm),
  };
}

export function pickRulerSteps(pxPerMm: number): { minorMm: number; majorMm: number } {
  const candidates = [
    { minorMm: 1, majorMm: 10 },
    { minorMm: 5, majorMm: 20 },
    { minorMm: 10, majorMm: 50 },
    { minorMm: 20, majorMm: 100 },
    { minorMm: 50, majorMm: 200 },
    { minorMm: 100, majorMm: 500 },
  ];
  const minMajorPx = 56;
  for (const step of candidates) {
    if (step.majorMm * pxPerMm >= minMajorPx) {
      return step;
    }
  }
  return { minorMm: 200, majorMm: 1000 };
}

export function formatRulerLabel(mm: number, unit: DisplayUnit): string {
  if (unit === 'cm') {
    const cm = mm / 10;
    return Number.isInteger(cm) ? String(cm) : cm.toFixed(1);
  }
  return String(Math.round(mm));
}

export function generateRulerTicks(
  minMm: number,
  maxMm: number,
  pxPerMm: number,
  unit: DisplayUnit = 'mm',
): RulerTick[] {
  const { minorMm, majorMm } = pickRulerSteps(pxPerMm);
  const first = Math.floor(minMm / minorMm) * minorMm;
  const ticks: RulerTick[] = [];
  for (let mm = first; mm <= maxMm + minorMm * 0.5; mm += minorMm) {
    const rounded = Math.round(mm * 1000) / 1000;
    const major = Math.abs(rounded % majorMm) < 1e-6;
    ticks.push({
      mm: rounded,
      major,
      label: major ? formatRulerLabel(rounded, unit) : '',
    });
  }
  return ticks;
}
