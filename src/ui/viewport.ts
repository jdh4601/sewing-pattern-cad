import type { DisplayUnit, Vec2 } from '../model/document';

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
