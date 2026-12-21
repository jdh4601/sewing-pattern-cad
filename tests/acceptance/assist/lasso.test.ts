import { describe, expect, it } from 'vitest';
import skirtV2 from '../../../fixtures/skirt.v2.pattern.json';
import { selectInLasso } from '../../../src/core/assist/lasso';
import { AssistElementKind, type LassoPath } from '../../../src/core/assist/types';
import { evaluateDocument } from '../../../src/core/evaluate';
import type { Annotation, Vec2 } from '../../../src/model/document';
import { loadPracticeSkirt } from './helpers';

function rectPath(x0: number, y0: number, x1: number, y1: number): LassoPath {
  return [
    { x: x0, y: y0 },
    { x: x1, y: y0 },
    { x: x1, y: y1 },
    { x: x0, y: y1 },
  ];
}

/** Simulates sheet -> screen -> sheet coordinate round-trip at any zoom & pan. */
function roundTripAtZoom(path: LassoPath, zoom: number, pan: Vec2): LassoPath {
  return path.map((pt) => {
    const screenX = pt.x * zoom + pan.x;
    const screenY = pt.y * zoom + pan.y;
    return { x: (screenX - pan.x) / zoom, y: (screenY - pan.y) / zoom };
  });
}

describe('lasso selection in sheet mm (PRD R11)', () => {
  it('selects front-hip inside a circle around (260, 200) and excludes outside points', () => {
    const doc = loadPracticeSkirt();
    const evaluated = evaluateDocument(doc);
    const selection = selectInLasso(doc, evaluated, rectPath(240, 180, 280, 220));

    const pointIds = selection.targets
      .filter((el) => el.kind === AssistElementKind.Point)
      .map((el) => el.id);
    expect(pointIds).toEqual(['front-hip']);
    expect(selection.targets.find((el) => el.id === 'front-hip')).toMatchObject({
      kind: 'point',
      pieceId: 'front',
    });
    expect(selection.nearestSuggestion).toBeUndefined();
  });

  it('applies piece placement when selecting elements on the back piece', () => {
    const doc = loadPracticeSkirt();
    const evaluated = evaluateDocument(doc);
    // back piece placement is (360, 0), so back-hip is at sheet (620, 200).
    const selection = selectInLasso(doc, evaluated, rectPath(600, 180, 640, 220));

    const pointIds = selection.targets
      .filter((el) => el.kind === AssistElementKind.Point)
      .map((el) => el.id);
    expect(pointIds).toEqual(['back-hip']);
    expect(selection.targets.find((el) => el.id === 'back-hip')?.pieceId).toBe('back');
  });

  it('selects both points and enclosed line/spline segments inside a wider circle', () => {
    const doc = loadPracticeSkirt();
    const evaluated = evaluateDocument(doc);

    const sideSelection = selectInLasso(doc, evaluated, rectPath(235, -15, 285, 220));
    const sideIds = sideSelection.targets.map((el) => el.id);
    expect(sideIds).toContain('front-side-waist');
    expect(sideIds).toContain('front-hip');
    expect(sideIds).toContain('front-side-upper');

    const hemSelection = selectInLasso(doc, evaluated, rectPath(-15, 545, 325, 600));
    const hemIds = hemSelection.targets.map((el) => el.id);
    expect(hemIds).toContain('front-side-hem');
    expect(hemIds).toContain('front-hem-mid');
    expect(hemIds).toContain('front-center-hem');
    expect(hemIds).toContain('front-hem');
  });

  it('returns identical selections across zoom levels (0.25x to 4x)', () => {
    const doc = loadPracticeSkirt();
    const evaluated = evaluateDocument(doc);
    const basePath = rectPath(235, -15, 285, 220);
    const baseline = selectInLasso(doc, evaluated, basePath);

    for (const [zoom, pan] of [
      [0.25, { x: -120, y: 45 }],
      [0.5, { x: 80, y: -30 }],
      [1, { x: 0, y: 0 }],
      [2, { x: 310, y: 190 }],
      [4, { x: -500, y: 420 }],
    ] as const) {
      const converted = roundTripAtZoom(basePath, zoom, pan);
      expect(selectInLasso(doc, evaluated, converted)).toEqual(baseline);
    }
  });

  it('suggests the single nearest segment when the circle contains no elements', () => {
    const doc = loadPracticeSkirt();
    const evaluated = evaluateDocument(doc);
    // Above the middle of front-waist (0,0)-(245,0), far from all vertices and other edges.
    const selection = selectInLasso(doc, evaluated, rectPath(105, -50, 135, -25));

    expect(selection.targets).toEqual([]);
    expect(selection.nearestSuggestion).toBeDefined();
    expect(selection.nearestSuggestion?.kind).toBe(AssistElementKind.Segment);
    expect(selection.nearestSuggestion?.id).toBe('front-waist');
    expect(selection.nearestSuggestion?.pieceId).toBe('front');
  });

  it('matches the targetIds recorded in skirt.v2.pattern.json annotations', () => {
    const doc = loadPracticeSkirt();
    const evaluated = evaluateDocument(doc);
    const annotations = skirtV2.annotations as readonly Annotation[];

    for (const note of annotations) {
      const selection = selectInLasso(doc, evaluated, note.path);
      const selectedIds = new Set(selection.targets.map((el) => el.id));
      for (const expectedId of note.targetIds) {
        expect(selectedIds.has(expectedId)).toBe(true);
      }
    }
  });
});
