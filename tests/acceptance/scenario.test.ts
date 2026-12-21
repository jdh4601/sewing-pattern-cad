import { describe, expect, it } from 'vitest';
import skirt from '../../fixtures/skirt.pattern.json';
import { evaluateDocument } from '../../src/core/evaluate';
import type { PatternDocument, PatternPoint, Result } from '../../src/model/document';
import { duplication, format, history, patternImport, point } from './coreContracts';

function practiceSkirt(): PatternDocument {
  // JSON imports widen literals. The document parser will validate them once available.
  return structuredClone(skirt) as PatternDocument;
}

function hipPoint(document: PatternDocument, pieceName: string): PatternPoint {
  const piece = document.pieces.find(({ name }) => name === pieceName);
  const hip = document.points.find(({ pieceId, x }) => pieceId === piece?.id && x.kind === 'formula');
  if (!hip) throw new Error(`Missing hip point for ${pieceName}`);
  return hip;
}

function expectHipWidths(document: PatternDocument, front: number, back: number) {
  const result = evaluateDocument(document);
  expect(result.errors).toEqual([]);
  expect(result.points.get(hipPoint(document, '앞판 반쪽').id)?.x.value).toBe(front);
  expect(result.points.get(hipPoint(document, '뒤판 반쪽').id)?.x.value).toBe(back);
}

function withHipCircumference(document: PatternDocument, value: number): PatternDocument {
  return {
    ...document,
    dimensions: document.dimensions.map((dimension) =>
      dimension.name === '엉덩이둘레' ? { ...dimension, value } : dimension),
  };
}

function opened<T>(result: Result<T, { message: string }>): T {
  if (!result.ok) throw new Error(result.error.message);
  return result.value;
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
    const resized = withHipCircumference(structuredClone(original), 1000);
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

  it.skipIf(!point || !duplication || !format || !patternImport || !history)(
    'moves +5, duplicates, saves and reopens at 275/270, resets to 270 and undoes to 275',
    () => {
      if (!point || !duplication || !format || !patternImport || !history) {
        throw new Error('Missing editing or file operations');
      }
      const initial = opened(patternImport.loadDocument(skirt));
      expectHipWidths(initial, 260, 260);
      const original = point.movePoint(initial, hipPoint(initial, '앞판 반쪽').id, { x: 5, y: 0 });
      expectHipWidths(original, 265, 260);

      let nextId = 0;
      const copy = duplication.duplicateDocument(original, () => `copy-${++nextId}`);
      const resized = withHipCircumference(copy, 1000);
      expectHipWidths(resized, 275, 270);
      const reopened = opened(format.parseDocument(format.serializeDocument(resized)));
      expect(reopened).toEqual(resized);
      expectHipWidths(reopened, 275, 270);
      const front = hipPoint(reopened, '앞판 반쪽');
      expect(front.id).not.toBe(hipPoint(original, '앞판 반쪽').id);

      const reset = history.doCommand(history.createHistory(reopened), point.resetOffset(reopened, front.id, 'x'));
      expectHipWidths(reset.present, 270, 270);
      expectHipWidths(history.undo(reset).present, 275, 270);
      const reopenedOriginal = opened(format.parseDocument(format.serializeDocument(original)));
      expectHipWidths(reopenedOriginal, 265, 260);
      expect(hipPoint(reopenedOriginal, '앞판 반쪽').x).toMatchObject({ expression: '엉덩이선폭', offset: 5 });
      expect(front.x).toMatchObject({ expression: '엉덩이선폭', offset: 5 });
      expect(reopened.variables.map(({ expression }) => expression)).toEqual(
        initial.variables.map(({ expression }) => expression),
      );
    },
  );
});
