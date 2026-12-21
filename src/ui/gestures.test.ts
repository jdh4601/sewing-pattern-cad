import { describe, expect, it } from 'vitest';

import { viewportFromWheelEvent } from './gestures';
import { docToScreen, panViewport, screenToDoc, zoomViewportAt, type Viewport } from './viewport';

describe('Task 07: trackpad pan and pinch zoom gestures', () => {
  const initial: Viewport = { originX: -20, originY: -10, pxPerMm: 2 };

  it('keeps_docPointUnderPointerFixed_whenPinchZooming', () => {
    const pointerScreen = { x: 240, y: 180 };
    const beforeDoc = screenToDoc(pointerScreen, initial);

    const zoomed = zoomViewportAt(initial, 1.5, pointerScreen);
    const afterDoc = screenToDoc(pointerScreen, zoomed);

    expect(afterDoc.x).toBeCloseTo(beforeDoc.x, 6);
    expect(afterDoc.y).toBeCloseTo(beforeDoc.y, 6);
    expect(docToScreen(beforeDoc, zoomed).x).toBeCloseTo(pointerScreen.x, 6);
    expect(docToScreen(beforeDoc, zoomed).y).toBeCloseTo(pointerScreen.y, 6);
  });

  it('pans_viewport_onTwoFingerScrollWheelWithoutCtrl', () => {
    const next = viewportFromWheelEvent(
      { deltaX: 40, deltaY: 20, ctrlKey: false, metaKey: false, clientX: 100, clientY: 100 },
      initial,
      { left: 0, top: 0 },
    );
    expect(next.originX).toBeCloseTo(0, 6);
    expect(next.originY).toBeCloseTo(0, 6);
    expect(next.pxPerMm).toBe(initial.pxPerMm);
  });

  it('zooms_aroundPointer_onMacTrackpadPinchWheelWithCtrl', () => {
    const rect = { left: 50, top: 30 };
    const pointerClient = { clientX: 250, clientY: 150 };
    const localPointer = { x: 200, y: 120 };
    const beforeDoc = screenToDoc(localPointer, initial);

    const next = viewportFromWheelEvent(
      { deltaX: 0, deltaY: -40, ctrlKey: true, metaKey: false, ...pointerClient },
      initial,
      rect,
    );

    expect(next.pxPerMm).toBeGreaterThan(initial.pxPerMm);
    const afterDoc = screenToDoc(localPointer, next);
    expect(afterDoc.x).toBeCloseTo(beforeDoc.x, 6);
    expect(afterDoc.y).toBeCloseTo(beforeDoc.y, 6);
  });

  it('pans_viewport_byScreenPixels_forMouseDragPan', () => {
    const panned = panViewport(initial, 50, -30);
    expect(panned.originX).toBeCloseTo(-45, 6);
    expect(panned.originY).toBeCloseTo(5, 6);
  });
});
