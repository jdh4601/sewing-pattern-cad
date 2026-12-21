import { describe, expect, it } from 'vitest';

import type { PatternDocument } from '../../model/document';
import { createSquareDocument } from '../../model/samples';
import { compareSegments } from '../compare';
import { evaluateDocument } from '../evaluate';
import { createHistory, doCommand, undo } from '../history';
import { buildAssistPreview } from './preview';

function createSkirtLikeDoc(): PatternDocument {
  const doc = createSquareDocument();
  doc.pieces[0]!.name = '앞판';
  doc.dimensions.push(
    { id: 'dim-hip', name: '엉덩이둘레', value: 960, label: '엉덩이둘레' },
    { id: 'dim-ease', name: '전체여유량', value: 80, label: '전체여유량' },
  );
  doc.variables.push({
    id: 'var-hip-width',
    name: '엉덩이선폭',
    expression: '(엉덩이둘레 + 전체여유량) / 4',
  });
  doc.points[1] = {
    ...doc.points[1]!,
    label: '앞판 엉덩이 옆점',
    x: { kind: 'formula', expression: '엉덩이선폭', offset: 0, locked: false },
    y: { kind: 'formula', expression: '0', offset: 0, locked: false },
  };
  return doc;
}

describe('buildAssistPreview', () => {
  it('computes formula offset preview (260 -> 265 mm) without mutating the input document', () => {
    const doc = createSkirtLikeDoc();
    const snapshot = structuredClone(doc);
    const evaluated = evaluateDocument(doc);

    const preview = buildAssistPreview(doc, evaluated, [
      { type: 'offset_point', pointId: 'p2', axis: 'x', deltaMm: 5 },
    ]);

    expect(doc).toEqual(snapshot);
    expect(preview.ok).toBe(true);
    if (!preview.ok) return;

    expect(preview.value.changes).toEqual([
      {
        elementId: 'p2',
        label: '앞판 · 엉덩이 옆점 · X',
        before: { base: 260, offset: 0, value: 260 },
        after: { base: 260, offset: 5, value: 265 },
      },
    ]);

    const nextEval = evaluateDocument(preview.value.next);
    expect(nextEval.points.get('p2')?.x).toEqual({ base: 260, offset: 5, value: 265 });
  });

  it('applies multiple commands in a single preview that undoes in one history step', () => {
    const doc = createSkirtLikeDoc();
    const evaluated = evaluateDocument(doc);

    const preview = buildAssistPreview(doc, evaluated, [
      { type: 'offset_point', pointId: 'p2', axis: 'x', deltaMm: 5 },
      { type: 'lock_axis', pointId: 'p2', axis: 'x', locked: true },
    ]);
    expect(preview.ok).toBe(true);
    if (!preview.ok) return;

    const h0 = createHistory(doc);
    const h1 = doCommand(h0, preview.value.next);
    expect(h1.present.points[1]!.x).toEqual({ kind: 'formula', expression: '엉덩이선폭', offset: 5, locked: true });

    const h2 = undo(h1);
    expect(h2.present).toEqual(doc);
  });

  it('resets formula offset and moves free points accurately', () => {
    const doc = createSkirtLikeDoc();
    doc.points[1]!.x = { kind: 'formula', expression: '엉덩이선폭', offset: 5, locked: false };
    const evaluated = evaluateDocument(doc);

    const resetPreview = buildAssistPreview(doc, evaluated, [
      { type: 'reset_offset', pointId: 'p2', axis: 'x' },
    ]);
    expect(resetPreview.ok).toBe(true);
    if (resetPreview.ok) {
      expect(resetPreview.value.changes[0]).toMatchObject({
        before: { base: 260, offset: 5, value: 265 },
        after: { base: 260, offset: 0, value: 260 },
      });
    }

    const freePreview = buildAssistPreview(doc, evaluated, [
      { type: 'move_free_point', pointId: 'p1', dxMm: 10, dyMm: -4 },
    ]);
    expect(freePreview.ok).toBe(true);
    if (freePreview.ok) {
      expect(freePreview.value.changes).toHaveLength(2);
      const nextEval = evaluateDocument(freePreview.value.next);
      expect(nextEval.points.get('p1')?.x.value).toBe(10);
      expect(nextEval.points.get('p1')?.y.value).toBe(-4);
    }
  });

  it('updates dimensions and reports dimension and affected point changes', () => {
    const doc = createSkirtLikeDoc();
    const evaluated = evaluateDocument(doc);

    const preview = buildAssistPreview(doc, evaluated, [
      { type: 'set_dimension', dimensionId: 'dim-hip', valueMm: 1000 },
    ]);
    expect(preview.ok).toBe(true);
    if (!preview.ok) return;

    expect(preview.value.changes[0]).toEqual({
      elementId: 'dim-hip',
      label: '엉덩이둘레',
      before: { base: 960, offset: 0, value: 960 },
      after: { base: 1000, offset: 0, value: 1000 },
    });
    const nextEval = evaluateDocument(preview.value.next);
    expect(nextEval.points.get('p2')?.x.value).toBe(270);
  });

  it('solves match_segment_length so segment length matches reference segment within 0.01 mm', () => {
    const doc = createSkirtLikeDoc();
    // s1 is p1(0,0) -> p2(260,0) (length 260); s3 is p3(100,100) -> p4(0,100) (length 100)
    // Match s1 to s3 by moving p2 along x -> p2.x should become 100 (offset -160)
    const evaluated = evaluateDocument(doc);

    const preview = buildAssistPreview(doc, evaluated, [
      { type: 'match_segment_length', segmentId: 's1', referenceSegmentId: 's3', pointId: 'p2', axis: 'x' },
    ]);
    expect(preview.ok).toBe(true);
    if (!preview.ok) return;

    const nextEval = evaluateDocument(preview.value.next);
    const cmp = compareSegments(preview.value.next, nextEval, 's1', 's3');
    expect(cmp.ok).toBe(true);
    if (cmp.ok) {
      expect(cmp.value.difference).toBeLessThan(0.01);
    }
  });

  it('rejects match_segment_length when target length cannot be achieved along the chosen axis', () => {
    const doc = createSquareDocument();
    // s4 is p4(0,100) -> p1(0,0) length 100. Make s2 length 80 by moving p3.y to 80.
    doc.points[2]!.y = { kind: 'free', value: 80 };
    const evaluated = evaluateDocument(doc);

    // Moving p1 along x can only lengthen s4 (>= 100), never shorten it to 80!
    const preview = buildAssistPreview(doc, evaluated, [
      { type: 'match_segment_length', segmentId: 's4', referenceSegmentId: 's2', pointId: 'p1', axis: 'x' },
    ]);
    expect(preview.ok).toBe(false);
    if (!preview.ok) {
      expect(preview.error.code).toBe('not-applicable');
    }
  });

  it('rejects empty command list', () => {
    const doc = createSquareDocument();
    const evaluated = evaluateDocument(doc);
    expect(buildAssistPreview(doc, evaluated, [])).toMatchObject({
      ok: false,
      error: { code: 'not-applicable' },
    });
  });

  it('matches spline side seam length against another spline seam within 0.01 mm', () => {
    const doc = createSkirtLikeDoc();
    // Add a mid point on right side to create a curved spline and a shorter straight reference segment
    doc.points.push({
      id: 'p-mid',
      pieceId: doc.pieces[0]!.id,
      label: '앞판 옆선 중간점',
      x: { kind: 'formula', expression: '엉덩이선폭 + 10', offset: 0, locked: false },
      y: { kind: 'free', value: 50 },
    });
    doc.segments.push({
      id: 's-curve',
      pieceId: doc.pieces[0]!.id,
      kind: 'spline',
      role: 'guide',
      pointIds: ['p2', 'p-mid', 'p3'],
    });
    // Move p3 to (260, 120) so s-curve is longer than s3 (which is 260 mm if p3.x=260, wait s3 is p3->p4(0,100))
    // Keep p3 at (260, 100), s-curve runs (260,0) -> (270,50) -> (260,100), length ~103 mm.
    // s4 runs (0,100) -> (0,0), length 100 mm. Move p-mid along x so s-curve matches s4 (100 mm -> straightens p-mid to x=260).
    doc.points[2]!.x = { kind: 'free', value: 260 };
    const evaluated = evaluateDocument(doc);

    const preview = buildAssistPreview(doc, evaluated, [
      { type: 'match_segment_length', segmentId: 's-curve', referenceSegmentId: 's4', pointId: 'p-mid', axis: 'x' },
    ]);
    expect(preview.ok).toBe(true);
    if (!preview.ok) return;

    const nextEval = evaluateDocument(preview.value.next);
    const cmp = compareSegments(preview.value.next, nextEval, 's-curve', 's4');
    expect(cmp.ok).toBe(true);
    if (cmp.ok) {
      expect(cmp.value.difference).toBeLessThan(0.01);
    }
  });
});
