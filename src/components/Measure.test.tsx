import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { compareSegmentsDoc, evaluatePatternDocument, movePointDoc } from '../ui/coreAdapter';
import { createSkirtPracticeDocument } from '../ui/fixtures/skirtFixture';
import { Measure } from './Measure';

describe('Task 12: Measure two-segment length comparison', () => {
  it('shows_zeroDifference_forIdenticalSegments_andNonZeroAfterFrontOffset', () => {
    const skirt = createSkirtPracticeDocument();
    const baseEval = evaluatePatternDocument(skirt);
    const sameDiff = compareSegmentsDoc(skirt, baseEval, 'f-seg-side', 'b-seg-side');
    expect(sameDiff?.diff).toBeCloseTo(0, 4);

    const movedSkirt = movePointDoc(skirt, 'f-hip-side', { x: 5, y: 0 });
    const movedEval = evaluatePatternDocument(movedSkirt);
    const changedDiff = compareSegmentsDoc(movedSkirt, movedEval, 'f-seg-side', 'b-seg-side');
    expect(changedDiff).not.toBeNull();
    expect(Math.abs(changedDiff!.diff)).toBeGreaterThan(0);

    render(
      <Measure
        document={movedSkirt}
        evaluated={movedEval}
        segmentIds={['f-seg-side', 'b-seg-side']}
        onSelectCompareSegments={vi.fn()}
      />,
    );

    expect(screen.getByLabelText('두 선 길이 차이')).toBeTruthy();
    expect(screen.getByLabelText('첫 번째 비교 선')).toBeTruthy();
    expect(screen.getByLabelText('두 번째 비교 선')).toBeTruthy();
  });
});
