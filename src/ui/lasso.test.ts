import { describe, expect, it } from 'vitest';

import {
  appendLassoPoint,
  beginLasso,
  circledNumber,
  computeLassoBounds,
  lassoBubbleAnchor,
  lassoPathToSvgD,
} from './lasso';

describe('Task 28: lasso freehand geometry helpers', () => {
  it('filters_subThresholdPoints_andPreservesSheetMmPath', () => {
    let path = beginLasso({ x: 100, y: 100 });
    path = appendLassoPoint(path, { x: 100.5, y: 100.5 }, 2);
    expect(path).toHaveLength(1);

    path = appendLassoPoint(path, { x: 120, y: 100 }, 2);
    path = appendLassoPoint(path, { x: 120, y: 140 }, 2);
    expect(path).toHaveLength(3);

    const d = lassoPathToSvgD(path, true);
    expect(d).toBe('M 100 100 L 120 100 L 120 140 Z');
  });

  it('computes_boundsAndBubbleAnchor_onRightSideOfCircle', () => {
    const path = [
      { x: 240, y: 160 },
      { x: 280, y: 160 },
      { x: 280, y: 200 },
      { x: 240, y: 200 },
    ];
    expect(computeLassoBounds(path)).toEqual({ minX: 240, minY: 160, maxX: 280, maxY: 200 });
    expect(lassoBubbleAnchor(path)).toEqual({ x: 280, y: 180 });
  });

  it('formats_circledCandidateNumbers_①②③', () => {
    expect(circledNumber(0)).toBe('①');
    expect(circledNumber(1)).toBe('②');
    expect(circledNumber(2)).toBe('③');
    expect(circledNumber(10)).toBe('(11)');
  });
});
