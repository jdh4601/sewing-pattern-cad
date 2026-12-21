import { describe, expect, it } from 'vitest';
import { validateAssistCommand } from '../../../src/core/assist/commands';
import { buildAssistPreview } from '../../../src/core/assist/preview';
import type { AssistCommand } from '../../../src/core/assist/types';
import { evaluateDocument } from '../../../src/core/evaluate';
import { createHistory, doCommand, redo, undo } from '../../../src/core/history';
import { validateDocumentPieces } from '../../../src/core/validate';
import { applyPrecondition, loadPracticeSkirt } from './helpers';

const KOREAN_CHAR = /[가-힣]/;

function lineLength(doc: ReturnType<typeof loadPracticeSkirt>, segmentId: string): number {
  const evaluated = evaluateDocument(doc);
  const seg = doc.segments.find((s) => s.id === segmentId);
  if (!seg || seg.pointIds.length !== 2) throw new Error(`Expected line segment ${segmentId}`);
  const a = evaluated.points.get(seg.pointIds[0]!);
  const b = evaluated.points.get(seg.pointIds[1]!);
  if (!a || !b) throw new Error(`Missing evaluated endpoints for ${segmentId}`);
  return Math.hypot(b.x.value - a.x.value, b.y.value - a.y.value);
}

describe('assist command validation (PRD R13)', () => {
  it('accepts valid commands targeting elements inside the lasso (and outside references)', () => {
    const doc = applyPrecondition(loadPracticeSkirt(), {
      pointOffsets: [{ pointId: 'front-hip', axis: 'x', offset: 15 }],
    });
    const evaluated = evaluateDocument(doc);

    const cases: readonly { command: AssistCommand; targets: readonly string[] }[] = [
      { command: { type: 'offset_point', pointId: 'front-hip', axis: 'x', deltaMm: 5 }, targets: ['front-hip'] },
      { command: { type: 'reset_offset', pointId: 'front-hip', axis: 'x' }, targets: ['front-hip'] },
      { command: { type: 'move_free_point', pointId: 'front-side-hem', dxMm: 8, dyMm: -4 }, targets: ['front-side-hem'] },
      { command: { type: 'set_dimension', dimensionId: 'hip', valueMm: 1000 }, targets: ['front-hip'] },
      { command: { type: 'lock_axis', pointId: 'front-hip', axis: 'x', locked: true }, targets: ['front-hip'] },
      {
        command: {
          type: 'match_segment_length',
          segmentId: 'front-side-upper',
          referenceSegmentId: 'back-side-upper', // outside the circle: allowed as reference only
          pointId: 'front-hip',
          axis: 'y',
        },
        targets: ['front-side-waist', 'front-hip', 'front-side-upper'],
      },
    ];

    for (const { command, targets } of cases) {
      expect(validateAssistCommand(doc, evaluated, command, targets)).toEqual({ ok: true, value: command });
    }
  });

  it('rejects modifying elements outside targetIds with not-a-target', () => {
    const doc = loadPracticeSkirt();
    const evaluated = evaluateDocument(doc);
    const cmd: AssistCommand = { type: 'offset_point', pointId: 'back-hip', axis: 'x', deltaMm: 5 };
    const result = validateAssistCommand(doc, evaluated, cmd, ['front-hip']);

    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.error.code).toBe('not-a-target');
    expect(result.error.message).toMatch(KOREAN_CHAR);
  });

  it('rejects offset_point and reset_offset on a locked formula axis with locked-axis', () => {
    const doc = applyPrecondition(loadPracticeSkirt(), {
      pointOffsets: [{ pointId: 'front-hip', axis: 'x', offset: 5 }],
      axisLocks: [{ pointId: 'front-hip', axis: 'x', locked: true }],
    });
    const evaluated = evaluateDocument(doc);

    for (const cmd of [
      { type: 'offset_point', pointId: 'front-hip', axis: 'x', deltaMm: 5 },
      { type: 'reset_offset', pointId: 'front-hip', axis: 'x' },
    ] as const) {
      const result = validateAssistCommand(doc, evaluated, cmd, ['front-hip']);
      expect(result.ok).toBe(false);
      if (result.ok) continue;
      expect(result.error.code).toBe('locked-axis');
      expect(result.error.message).toMatch(KOREAN_CHAR);
    }
  });

  it('rejects unknown elements, non-finite/invalid values, and mismatched coordinate kinds', () => {
    const doc = loadPracticeSkirt();
    const evaluated = evaluateDocument(doc);

    const unknown = validateAssistCommand(
      doc, evaluated, { type: 'offset_point', pointId: 'missing-pt', axis: 'x', deltaMm: 5 }, ['missing-pt'],
    );
    expect(unknown).toMatchObject({ ok: false, error: { code: 'unknown-element' } });

    const badDim = validateAssistCommand(
      doc, evaluated, { type: 'set_dimension', dimensionId: 'hip', valueMm: -50 }, ['front-hip'],
    );
    expect(badDim).toMatchObject({ ok: false, error: { code: 'invalid-value' } });

    const nanDelta = validateAssistCommand(
      doc, evaluated, { type: 'offset_point', pointId: 'front-hip', axis: 'x', deltaMm: Number.NaN }, ['front-hip'],
    );
    expect(nanDelta).toMatchObject({ ok: false, error: { code: 'invalid-value' } });

    const offsetOnFree = validateAssistCommand(
      doc, evaluated, { type: 'offset_point', pointId: 'front-side-hem', axis: 'x', deltaMm: 5 }, ['front-side-hem'],
    );
    expect(offsetOnFree).toMatchObject({ ok: false, error: { code: 'not-applicable' } });
  });
});

describe('assist preview, single-step undo, and post-apply validation (PRD R15)', () => {
  it('previews front-hip +5 mm without mutating the original document', () => {
    const doc = loadPracticeSkirt();
    const snapshot = structuredClone(doc);
    const evaluated = evaluateDocument(doc);

    const preview = buildAssistPreview(doc, evaluated, [
      { type: 'offset_point', pointId: 'front-hip', axis: 'x', deltaMm: 5 },
    ]);
    expect(preview.ok).toBe(true);
    if (!preview.ok) return;

    // Input document must remain untouched until user explicitly applies.
    expect(doc).toEqual(snapshot);
    expect(evaluateDocument(doc).points.get('front-hip')?.x.value).toBe(260);

    expect(preview.value.changes).toEqual([
      expect.objectContaining({
        elementId: 'front-hip',
        before: { base: 260, offset: 0, value: 260 },
        after: { base: 260, offset: 5, value: 265 },
      }),
    ]);
    expect(preview.value.changes[0]?.label).toMatch(KOREAN_CHAR);

    const nextEval = evaluateDocument(preview.value.next);
    expect(nextEval.errors).toEqual([]);
    expect(nextEval.points.get('front-hip')?.x).toEqual({ base: 260, offset: 5, value: 265 });
    expect(validateDocumentPieces(preview.value.next, nextEval)).toEqual([]);
  });

  it('applies a multi-command preview as a single undoable history entry', () => {
    const doc = loadPracticeSkirt();
    const evaluated = evaluateDocument(doc);

    const preview = buildAssistPreview(doc, evaluated, [
      { type: 'offset_point', pointId: 'front-hip', axis: 'x', deltaMm: 5 },
      { type: 'move_free_point', pointId: 'front-side-hem', dxMm: 6, dyMm: 3 },
    ]);
    expect(preview.ok).toBe(true);
    if (!preview.ok) return;

    const history = createHistory(doc);
    const applied = doCommand(history, preview.value.next);
    expect(applied.past).toHaveLength(1);
    expect(evaluateDocument(applied.present).points.get('front-hip')?.x.value).toBe(265);
    expect(evaluateDocument(applied.present).points.get('front-side-hem')?.x.value).toBe(316);

    const undone = undo(applied);
    expect(undone.present).toEqual(doc);
    expect(redo(undone).present).toEqual(preview.value.next);
  });

  it('adjusts front-hip Y via match_segment_length to match back-side-upper length', () => {
    const doc = applyPrecondition(loadPracticeSkirt(), {
      pointOffsets: [{ pointId: 'front-hip', axis: 'x', offset: 15 }],
    });
    const evaluated = evaluateDocument(doc);
    const preview = buildAssistPreview(doc, evaluated, [
      {
        type: 'match_segment_length',
        segmentId: 'front-side-upper',
        referenceSegmentId: 'back-side-upper',
        pointId: 'front-hip',
        axis: 'y',
      },
    ]);
    expect(preview.ok).toBe(true);
    if (!preview.ok) return;

    const frontLen = lineLength(preview.value.next, 'front-side-upper');
    const backLen = lineLength(preview.value.next, 'back-side-upper');
    expect(Math.abs(frontLen - backLen)).toBeLessThanOrEqual(0.1);
  });

  it('surfaces geometry errors when post-apply validation runs on a self-intersecting edit', () => {
    const doc = loadPracticeSkirt();
    const evaluated = evaluateDocument(doc);
    // Moving front-side-hem far past the fold edge causes the outline to cross itself.
    const preview = buildAssistPreview(doc, evaluated, [
      { type: 'move_free_point', pointId: 'front-side-hem', dxMm: -500, dyMm: -400 },
    ]);
    expect(preview.ok).toBe(true);
    if (!preview.ok) return;

    const nextEval = evaluateDocument(preview.value.next);
    const pieceErrors = validateDocumentPieces(preview.value.next, nextEval);
    expect(pieceErrors.some((entry) => entry.error.code === 'self-intersection')).toBe(true);
  });
});
