import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { createSquareDocument } from '../model/samples';
import { evaluatePatternDocument, findSnapTargetDoc } from '../ui/coreAdapter';
import { createInitialState, editorReducer } from '../ui/state/reducer';
import { ToolKind } from '../ui/state/types';
import { Toolbar } from './Toolbar';

describe('Task 08: Toolbar, numeric point entry, snap, connect vs align', () => {
  it('places_pointNumerically_fromToolbar', () => {
    const onPlaceNumericPoint = vi.fn();
    render(
      <Toolbar
        tool={ToolKind.Point}
        unit="mm"
        snapSettings={{ endpoint: true, midpoint: true, grid: true, gridStepMm: 10 }}
        connectMode="connect"
        draftPointCount={0}
        onSelectTool={vi.fn()}
        onUpdateSnap={vi.fn()}
        onChangeConnectMode={vi.fn()}
        onPlaceNumericPoint={onPlaceNumericPoint}
        onFinishDraft={vi.fn()}
        onCancelDraft={vi.fn()}
      />,
    );

    fireEvent.change(screen.getByLabelText('새 점 X 좌표'), { target: { value: '100' } });
    fireEvent.change(screen.getByLabelText('새 점 Y 좌표'), { target: { value: '150' } });
    fireEvent.click(screen.getByRole('button', { name: '좌표로 점 찍기' }));

    expect(onPlaceNumericPoint).toHaveBeenCalledWith(100, 150);
  });

  it('finds_endpointMidpointAndGridSnapTargets_withPriority', () => {
    const doc = createSquareDocument();
    const evaluated = evaluatePatternDocument(doc);

    const endpoint = findSnapTargetDoc(doc, evaluated, { x: 101, y: 1 }, {
      radiusMm: 5,
      gridStepMm: 10,
      enableEndpoint: true,
      enableMidpoint: true,
      enableGrid: true,
    });
    expect(endpoint?.kind).toBe('endpoint');
    expect(endpoint?.targetPointId).toBe('p2');

    const midpoint = findSnapTargetDoc(doc, evaluated, { x: 51, y: 1 }, {
      radiusMm: 5,
      gridStepMm: 10,
      enableEndpoint: true,
      enableMidpoint: true,
      enableGrid: true,
    });
    expect(midpoint?.kind).toBe('midpoint');
    expect(midpoint?.point).toEqual({ x: 50, y: 0 });

    const grid = findSnapTargetDoc(doc, evaluated, { x: 31, y: 42 }, {
      radiusMm: 5,
      gridStepMm: 10,
      enableEndpoint: true,
      enableMidpoint: true,
      enableGrid: true,
    });
    expect(grid?.kind).toBe('grid');
    expect(grid?.point).toEqual({ x: 30, y: 40 });
  });

  it('distinguishes_connectSharePoint_fromAlignNewPoint_inReducer', () => {
    let state = createInitialState(createSquareDocument());
    state = editorReducer(state, { type: 'SET_TOOL', tool: ToolKind.Line });

    // Connect mode: reuses p1 and p3 IDs (no new points created)
    const countBefore = state.document.points.length;
    state = editorReducer(state, {
      type: 'DRAFT_ADD_POINT',
      docPoint: { x: 0, y: 0 },
      existingPointId: 'p1',
    });
    state = editorReducer(state, {
      type: 'DRAFT_ADD_POINT',
      docPoint: { x: 100, y: 100 },
      existingPointId: 'p3',
    });
    expect(state.document.points.length).toBe(countBefore);
    const lastSeg = state.document.segments[state.document.segments.length - 1]!;
    expect(lastSeg.pointIds).toEqual(['p1', 'p3']);

    // Align mode: copies coordinates to new independent points
    state = editorReducer(state, { type: 'SET_CONNECT_MODE', mode: 'align' });
    state = editorReducer(state, {
      type: 'DRAFT_ADD_POINT',
      docPoint: { x: 0, y: 0 },
      existingPointId: 'p1',
    });
    state = editorReducer(state, {
      type: 'DRAFT_ADD_POINT',
      docPoint: { x: 100, y: 0 },
      existingPointId: 'p2',
    });
    expect(state.document.points.length).toBe(countBefore + 2);
    const alignedSeg = state.document.segments[state.document.segments.length - 1]!;
    expect(alignedSeg.pointIds[0]).not.toBe('p1');
    expect(alignedSeg.pointIds[1]).not.toBe('p2');
  });
});
