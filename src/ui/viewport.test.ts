import { describe, expect, it } from 'vitest';

import {
  computeViewBox,
  docToScreen,
  generateRulerTicks,
  screenToDoc,
  type Viewport,
} from './viewport';

describe('viewport mm coordinates', () => {
  const viewport: Viewport = {
    originX: -40,
    originY: -30,
    pxPerMm: 2,
  };

  it('computes_svgViewBox_inMillimetres', () => {
    const viewBox = computeViewBox(viewport, 800, 600);
    expect(viewBox).toEqual({
      x: -40,
      y: -30,
      width: 400,
      height: 300,
    });
  });

  it('roundTrips_screenAndDocumentCoordinates_withoutDrift', () => {
    const doc = { x: 100, y: 100 };
    const screen = docToScreen(doc, viewport);
    expect(screen).toEqual({ x: 280, y: 260 });
    expect(screenToDoc(screen, viewport)).toEqual(doc);
  });

  it('generates_majorAndMinorRulerTicks_coveringVisibleRange', () => {
    const ticks = generateRulerTicks(-20, 120, 2);
    const majorValues = ticks.filter((tick) => tick.major).map((tick) => tick.mm);
    expect(majorValues).toContain(0);
    expect(majorValues).toContain(100);
    expect(ticks.some((tick) => !tick.major)).toBe(true);
  });
});
