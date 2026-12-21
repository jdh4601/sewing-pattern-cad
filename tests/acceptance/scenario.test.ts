import { describe, expect, it } from 'vitest';
import skirt from '../../fixtures/skirt.pattern.json';
import { evaluateDocument } from '../../src/core/evaluate';
import type { PatternDocument, PatternPoint } from '../../src/model/document';

function practiceSkirt(): PatternDocument {
  // JSON imports widen literals. The document parser will validate them once available.
  return structuredClone(skirt) as PatternDocument;
}

function expectHipWidths(document: PatternDocument, front: number, back: number) {
  const result = evaluateDocument(document);
  expect(result.errors).toEqual([]);
  expect(result.points.get('front-hip')?.x.value).toBe(front);
  expect(result.points.get('back-hip')?.x.value).toBe(back);
}

function withFrontOffset(document: PatternDocument, offset: number): PatternDocument {
  function changeOffset(point: PatternPoint): PatternPoint {
    if (point.id !== 'front-hip' || point.x.kind !== 'formula') return point;
    return { ...point, x: { ...point.x, offset } };
  }
  return { ...document, points: document.points.map(changeOffset) };
}

describe('practice skirt', () => {
  it('provides two labelled practice pieces with shared hip points along the side seams', () => {
    const document = practiceSkirt();
    expect(document.meta.practiceOnly).toBe(true);
    expect(document.pieces.map(({ id }) => id)).toEqual(['front', 'back']);
    for (const piece of document.pieces) {
      const segments = document.segments.filter(({ pieceId }) => pieceId === piece.id);
      const centerline = segments.find(({ id }) => id === piece.centerlineSegmentId);
      expect(centerline?.role).toBe('centerline');
      expect(segments.filter(({ pointIds }) => pointIds.includes(`${piece.id}-hip`))).toHaveLength(2);
      expect(segments).toContainEqual(expect.objectContaining({ kind: 'spline', role: 'outline' }));
    }
  });

  it('keeps the front correction and the original formulas across the PRD document states', () => {
    const initial = practiceSkirt();
    expectHipWidths(initial, 260, 260);

    // Construct inputs for the evaluator independently of editing and serialization.
    const original = withFrontOffset(initial, 5);
    expectHipWidths(original, 265, 260);
    const copy = structuredClone(original);
    const resized = {
      ...copy,
      dimensions: copy.dimensions.map((dimension) =>
        dimension.name === '엉덩이둘레' ? { ...dimension, value: 1000 } : dimension),
    };
    expectHipWidths(resized, 275, 270);
    expectHipWidths(withFrontOffset(resized, 0), 270, 270);
    expectHipWidths(original, 265, 260);
    expect(initial.variables).toEqual([expect.objectContaining({
      name: '엉덩이선폭',
      expression: '(엉덩이둘레 + 전체여유량) / 4',
    })]);
    expect(resized.variables).toEqual(initial.variables);
    for (const id of ['front-hip', 'back-hip']) {
      expect(resized.points.find((point) => point.id === id)?.x).toMatchObject({
        kind: 'formula', expression: '엉덩이선폭', offset: id === 'front-hip' ? 5 : 0,
      });
    }
  });

  it.todo('moves +5, duplicates, saves and reopens at 275/270, resets to 270 and undoes to 275 via product APIs');
});
