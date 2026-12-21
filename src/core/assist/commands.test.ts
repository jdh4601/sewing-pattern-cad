import { describe, expect, it } from 'vitest';

import type { PatternDocument } from '../../model/document';
import { createSquareDocument } from '../../model/samples';
import { evaluateDocument } from '../evaluate';
import { validateAssistCommand } from './commands';
import type { AssistCommand } from './types';

function createFormulaDoc(): PatternDocument {
  const doc = createSquareDocument();
  doc.dimensions.push(
    { id: 'dim-hip', name: '엉덩이둘레', value: 960, label: '엉덩이둘레' },
    { id: 'dim-ease', name: '전체여유량', value: 80, label: '전체여유량' },
    { id: 'dim-unused', name: '허리둘레', value: 700, label: '허리둘레' },
  );
  doc.variables.push({
    id: 'var-width',
    name: '엉덩이선폭',
    expression: '(엉덩이둘레 + 전체여유량) / 4',
  });
  // Make p2 a formula point (x = 엉덩이선폭, y = 0 locked)
  doc.points[1] = {
    ...doc.points[1]!,
    label: '엉덩이 옆점',
    x: { kind: 'formula', expression: '엉덩이선폭', offset: 0, locked: false },
    y: { kind: 'formula', expression: '0', offset: 0, locked: true },
  };
  return doc;
}

describe('validateAssistCommand', () => {
  it('allows offset_point on an unlocked formula axis inside targetIds', () => {
    const doc = createFormulaDoc();
    const evaluated = evaluateDocument(doc);
    const cmd: AssistCommand = { type: 'offset_point', pointId: 'p2', axis: 'x', deltaMm: 5 };

    expect(validateAssistCommand(doc, evaluated, cmd, ['p2'])).toEqual({ ok: true, value: cmd });
  });

  it('rejects commands targeting elements outside targetIds with not-a-target', () => {
    const doc = createFormulaDoc();
    const evaluated = evaluateDocument(doc);
    const cmd: AssistCommand = { type: 'offset_point', pointId: 'p2', axis: 'x', deltaMm: 5 };

    expect(validateAssistCommand(doc, evaluated, cmd, ['p1'])).toMatchObject({
      ok: false,
      error: { code: 'not-a-target' },
    });
  });

  it('rejects offset_point and reset_offset on a locked axis with locked-axis', () => {
    const doc = createFormulaDoc();
    const evaluated = evaluateDocument(doc);

    expect(
      validateAssistCommand(doc, evaluated, { type: 'offset_point', pointId: 'p2', axis: 'y', deltaMm: 5 }, ['p2']),
    ).toMatchObject({ ok: false, error: { code: 'locked-axis' } });

    expect(
      validateAssistCommand(doc, evaluated, { type: 'reset_offset', pointId: 'p2', axis: 'y' }, ['p2']),
    ).toMatchObject({ ok: false, error: { code: 'locked-axis' } });
  });

  it('rejects offset_point on a free axis and move_free_point on a formula axis', () => {
    const doc = createFormulaDoc();
    const evaluated = evaluateDocument(doc);

    expect(
      validateAssistCommand(doc, evaluated, { type: 'offset_point', pointId: 'p1', axis: 'x', deltaMm: 5 }, ['p1']),
    ).toMatchObject({ ok: false, error: { code: 'not-applicable' } });

    expect(
      validateAssistCommand(doc, evaluated, { type: 'move_free_point', pointId: 'p2', dxMm: 5, dyMm: 0 }, ['p2']),
    ).toMatchObject({ ok: false, error: { code: 'not-applicable' } });
  });

  it('allows move_free_point on a free point inside targetIds', () => {
    const doc = createFormulaDoc();
    const evaluated = evaluateDocument(doc);
    const cmd: AssistCommand = { type: 'move_free_point', pointId: 'p1', dxMm: 3, dyMm: -2 };

    expect(validateAssistCommand(doc, evaluated, cmd, ['p1'])).toEqual({ ok: true, value: cmd });
  });

  it('rejects non-finite deltas and negative dimensions with invalid-value', () => {
    const doc = createFormulaDoc();
    const evaluated = evaluateDocument(doc);

    expect(
      validateAssistCommand(doc, evaluated, { type: 'offset_point', pointId: 'p2', axis: 'x', deltaMm: Number.NaN }, ['p2']),
    ).toMatchObject({ ok: false, error: { code: 'invalid-value' } });

    expect(
      validateAssistCommand(doc, evaluated, { type: 'set_dimension', dimensionId: 'dim-hip', valueMm: -10 }, ['p2']),
    ).toMatchObject({ ok: false, error: { code: 'invalid-value' } });
  });

  it('allows set_dimension when referenced by a target point, and rejects unrelated dimensions', () => {
    const doc = createFormulaDoc();
    const evaluated = evaluateDocument(doc);

    expect(
      validateAssistCommand(doc, evaluated, { type: 'set_dimension', dimensionId: 'dim-hip', valueMm: 1000 }, ['p2']),
    ).toMatchObject({ ok: true });

    expect(
      validateAssistCommand(doc, evaluated, { type: 'set_dimension', dimensionId: 'dim-unused', valueMm: 720 }, ['p2']),
    ).toMatchObject({ ok: false, error: { code: 'not-a-target' } });
  });

  it('validates lock_axis on formula axes and rejects free axes', () => {
    const doc = createFormulaDoc();
    const evaluated = evaluateDocument(doc);

    expect(
      validateAssistCommand(doc, evaluated, { type: 'lock_axis', pointId: 'p2', axis: 'x', locked: true }, ['p2']),
    ).toMatchObject({ ok: true });

    expect(
      validateAssistCommand(doc, evaluated, { type: 'lock_axis', pointId: 'p1', axis: 'x', locked: true }, ['p1']),
    ).toMatchObject({ ok: false, error: { code: 'not-applicable' } });
  });

  it('validates match_segment_length with reference segment outside targetIds and rejects locked/non-target points', () => {
    const doc = createFormulaDoc();
    const evaluated = evaluateDocument(doc);

    // s1 (p1-p2) adjusted by moving p2 along x to match s3 (outside targetIds)
    const okCmd: AssistCommand = {
      type: 'match_segment_length',
      segmentId: 's1',
      referenceSegmentId: 's3',
      pointId: 'p2',
      axis: 'x',
    };
    expect(validateAssistCommand(doc, evaluated, okCmd, ['p2', 's1'])).toEqual({ ok: true, value: okCmd });

    // Locked axis y on p2 must fail
    expect(
      validateAssistCommand(doc, evaluated, { ...okCmd, axis: 'y' }, ['p2', 's1']),
    ).toMatchObject({ ok: false, error: { code: 'locked-axis' } });

    // pointId outside targetIds must fail
    expect(
      validateAssistCommand(doc, evaluated, okCmd, ['p1']),
    ).toMatchObject({ ok: false, error: { code: 'not-a-target' } });

    // pointId not on segment must fail
    expect(
      validateAssistCommand(doc, evaluated, { ...okCmd, pointId: 'p4' }, ['p4', 's1']),
    ).toMatchObject({ ok: false, error: { code: 'not-applicable' } });
  });

  it('rejects unknown element ids with unknown-element', () => {
    const doc = createFormulaDoc();
    const evaluated = evaluateDocument(doc);

    expect(
      validateAssistCommand(doc, evaluated, { type: 'offset_point', pointId: 'missing', axis: 'x', deltaMm: 5 }, ['missing']),
    ).toMatchObject({ ok: false, error: { code: 'unknown-element' } });
  });
});
