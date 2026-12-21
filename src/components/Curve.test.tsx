import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import type { PatternDocument } from '../model/document';
import { DOCUMENT_FORMAT, DOCUMENT_VERSION, SegmentKind, SegmentRole } from '../model/document';
import { evaluatePatternDocument } from '../ui/coreAdapter';
import { createSkirtPracticeDocument } from '../ui/fixtures/skirtFixture';
import { Curve } from './Curve';
import { Inspector } from './Inspector';

describe('Task 04-05: Curve rendering, duplicate-point error, and Inspector length', () => {
  it('renders_cubicBezierPath_forSplineSegment', () => {
    const doc = createSkirtPracticeDocument();
    const evaluated = evaluatePatternDocument(doc);
    const sideSegment = doc.segments.find((s) => s.id === 'f-seg-side')!;
    const frontPiece = doc.pieces.find((p) => p.id === 'front')!;

    const { container } = render(
      <svg>
        <Curve
          segment={sideSegment}
          piece={frontPiece}
          evaluated={evaluated}
          selected={false}
          onSelect={vi.fn()}
        />
      </svg>,
    );

    const path = container.querySelector('[data-segment-id="f-seg-side"]');
    expect(path).toBeTruthy();
    expect(path?.getAttribute('d')).toContain('C ');
  });

  it('renders_duplicatePointErrorMarker_whenConsecutivePointsMatch', () => {
    const dupDoc: PatternDocument = {
      format: DOCUMENT_FORMAT,
      version: DOCUMENT_VERSION,
      displayUnit: 'mm',
      meta: { title: '중복점 시험', practiceOnly: true, seamAllowanceIncluded: false },
      dimensions: [],
      variables: [],
      points: [
        { id: 'p1', pieceId: 'pc1', x: { kind: 'free', value: 0 }, y: { kind: 'free', value: 0 } },
        { id: 'p2', pieceId: 'pc1', x: { kind: 'free', value: 50 }, y: { kind: 'free', value: 50 } },
        { id: 'p3', pieceId: 'pc1', x: { kind: 'free', value: 50 }, y: { kind: 'free', value: 50 } },
      ],
      segments: [
        {
          id: 's-dup',
          pieceId: 'pc1',
          kind: SegmentKind.Spline,
          role: SegmentRole.Outline,
          pointIds: ['p1', 'p2', 'p3'],
        },
      ],
      pieces: [{ id: 'pc1', name: '시험 조각', outline: [], placement: { x: 0, y: 0 } }],
    };
    const evaluated = evaluatePatternDocument(dupDoc);

    const { container } = render(
      <svg>
        <Curve
          segment={dupDoc.segments[0]!}
          piece={dupDoc.pieces[0]!}
          evaluated={evaluated}
          selected={false}
          onSelect={vi.fn()}
        />
      </svg>,
    );

    const marker = container.querySelector('[data-error-code="duplicate-point"]');
    expect(marker).toBeTruthy();
  });

  it('shows_measuredCurveLength_inInspector_whenSegmentSelected', () => {
    const doc = createSkirtPracticeDocument();
    const evaluated = evaluatePatternDocument(doc);

    render(
      <Inspector
        document={doc}
        evaluated={evaluated}
        selection={{ kind: 'segment', id: 'f-seg-side' }}
        onUpdatePointCoord={vi.fn()}
        onResetPointOffset={vi.fn()}
        onToggleAxisLock={vi.fn()}
        onSelectError={vi.fn()}
      />,
    );

    expect(screen.getByText(/보간 곡선/)).toBeTruthy();
    const lengthEl = screen.getByLabelText('선택한 선의 실측 길이');
    expect(lengthEl.textContent).toMatch(/\d+(\.\d+)? mm/);
  });
});
