import { describe, expect, it } from 'vitest';

import { evaluatePatternDocument } from './coreAdapter';
import { createSkirtPracticeDocument } from './fixtures/skirtFixture';
import {
  computeDocumentBounds,
  computeViewBox,
  docToScreen,
  fitBoundsInViewport,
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

  it('computes_multiPieceBounds_andFitsEntirePracticeSkirt', () => {
    const skirt = createSkirtPracticeDocument();
    const evaluated = evaluatePatternDocument(skirt);
    const bounds = computeDocumentBounds(skirt, evaluated);
    expect(bounds.minX).toBe(0);
    expect(bounds.maxX).toBeGreaterThanOrEqual(615);
    expect(bounds.maxY).toBeGreaterThanOrEqual(608);

    const fitted = fitBoundsInViewport(bounds, 760, 520);
    const viewBox = computeViewBox(fitted, 760, 520);
    expect(viewBox.x).toBeLessThanOrEqual(bounds.minX);
    expect(viewBox.y).toBeLessThanOrEqual(bounds.minY);
    expect(viewBox.x + viewBox.width).toBeGreaterThanOrEqual(bounds.maxX);
    expect(viewBox.y + viewBox.height).toBeGreaterThanOrEqual(bounds.maxY);
  });
});
