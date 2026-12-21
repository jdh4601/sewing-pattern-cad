import { describe, expect, it } from 'vitest';

import { createSkirtPracticeDocument } from './fixtures/skirtFixture';
import { evaluatePatternDocument } from './coreAdapter';
import { applyPointDragDelta, beginPointDrag, finishPointDrag } from './drag';

describe('Task 03: point drag interaction', () => {
  it('moves_formulaPointByOffsetOnly_andPreservesFormulaThroughHipChange', () => {
    const startDoc = createSkirtPracticeDocument();
    const drag = beginPointDrag(startDoc, 'f-hip-side', { x: 260, y: 180 });
    const draggedDoc = applyPointDragDelta(drag, { x: 265, y: 180 });
    const finalDoc = finishPointDrag(draggedDoc);

    const movedEval = evaluatePatternDocument(finalDoc);
    const hipPoint = movedEval.points.get('f-hip-side');
    expect(hipPoint?.x).toEqual({ base: 260, offset: 5, value: 265 });

    const resizedDoc = {
      ...finalDoc,
      dimensions: finalDoc.dimensions.map((d) =>
        d.name === '엉덩이둘레' ? { ...d, value: 1000 } : d,
      ),
    };
    const resizedEval = evaluatePatternDocument(resizedDoc);
    expect(resizedEval.points.get('f-hip-side')?.x).toEqual({ base: 270, offset: 5, value: 275 });
    expect(resizedEval.points.get('b-hip-side')?.x).toEqual({ base: 270, offset: 0, value: 270 });
  });

  it('doesNotMove_lockedAxisDuringDrag', () => {
    const startDoc = createSkirtPracticeDocument();
    const lockedDoc = {
      ...startDoc,
      points: startDoc.points.map((p) =>
        p.id === 'f-hip-side' && p.x.kind === 'formula'
          ? { ...p, x: { ...p.x, locked: true } }
          : p,
      ),
    };
    const drag = beginPointDrag(lockedDoc, 'f-hip-side', { x: 260, y: 180 });
    const draggedDoc = applyPointDragDelta(drag, { x: 275, y: 195 });
    const evaluated = evaluatePatternDocument(draggedDoc);
    expect(evaluated.points.get('f-hip-side')?.x.value).toBe(260);
    expect(evaluated.points.get('f-hip-side')?.y.value).toBe(195);
  });
});
