import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import type { PatternDocument } from '../model/document';
import { DOCUMENT_FORMAT, DOCUMENT_VERSION, GeometryErrorCode, SegmentKind, SegmentRole } from '../model/document';
import {
  duplicateDocumentDoc,
  evaluatePatternDocument,
  validateDocumentPiecesDoc,
} from '../ui/coreAdapter';
import { createSkirtPracticeDocument } from '../ui/fixtures/skirtFixture';
import { Pieces } from './Pieces';

function makeOpenOutlineDoc(): PatternDocument {
  return {
    format: DOCUMENT_FORMAT,
    version: DOCUMENT_VERSION,
    displayUnit: 'mm',
    meta: { title: '열린 외곽', practiceOnly: true, seamAllowanceIncluded: false },
    dimensions: [],
    variables: [],
    points: [
      { id: 'p1', pieceId: 'pc1', x: { kind: 'free', value: 0 }, y: { kind: 'free', value: 0 } },
      { id: 'p2', pieceId: 'pc1', x: { kind: 'free', value: 100 }, y: { kind: 'free', value: 0 } },
      { id: 'p3', pieceId: 'pc1', x: { kind: 'free', value: 100 }, y: { kind: 'free', value: 100 } },
    ],
    segments: [
      { id: 's1', pieceId: 'pc1', kind: SegmentKind.Line, role: SegmentRole.Outline, pointIds: ['p1', 'p2'] },
      { id: 's2', pieceId: 'pc1', kind: SegmentKind.Line, role: SegmentRole.Outline, pointIds: ['p2', 'p3'] },
    ],
    pieces: [
      {
        id: 'pc1',
        name: '끊긴 조각',
        outline: [
          { segmentId: 's1', reversed: false },
          { segmentId: 's2', reversed: false },
        ],
        placement: { x: 0, y: 0 },
      },
    ],
  };
}

function makeSelfIntersectingDoc(): PatternDocument {
  return {
    format: DOCUMENT_FORMAT,
    version: DOCUMENT_VERSION,
    displayUnit: 'mm',
    meta: { title: '자기 교차', practiceOnly: true, seamAllowanceIncluded: false },
    dimensions: [],
    variables: [],
    points: [
      { id: 'p1', pieceId: 'pc1', x: { kind: 'free', value: 0 }, y: { kind: 'free', value: 0 } },
      { id: 'p2', pieceId: 'pc1', x: { kind: 'free', value: 100 }, y: { kind: 'free', value: 100 } },
      { id: 'p3', pieceId: 'pc1', x: { kind: 'free', value: 100 }, y: { kind: 'free', value: 0 } },
      { id: 'p4', pieceId: 'pc1', x: { kind: 'free', value: 0 }, y: { kind: 'free', value: 100 } },
    ],
    segments: [
      { id: 's1', pieceId: 'pc1', kind: SegmentKind.Line, role: SegmentRole.Outline, pointIds: ['p1', 'p2'] },
      { id: 's2', pieceId: 'pc1', kind: SegmentKind.Line, role: SegmentRole.Outline, pointIds: ['p2', 'p3'] },
      { id: 's3', pieceId: 'pc1', kind: SegmentKind.Line, role: SegmentRole.Outline, pointIds: ['p3', 'p4'] },
      { id: 's4', pieceId: 'pc1', kind: SegmentKind.Line, role: SegmentRole.Outline, pointIds: ['p4', 'p1'] },
    ],
    pieces: [
      {
        id: 'pc1',
        name: '교차 조각',
        outline: ['s1', 's2', 's3', 's4'].map((segmentId) => ({ segmentId, reversed: false })),
        placement: { x: 0, y: 0 },
      },
    ],
  };
}

describe('Task 10-11: Pieces list, validation errors, mm/cm toggle, duplicate document', () => {
  it('validates_closedSkirtPieces_asValid_andDetectsOpenAndSelfIntersection', () => {
    const skirt = createSkirtPracticeDocument();
    expect(validateDocumentPiecesDoc(skirt, evaluatePatternDocument(skirt))).toHaveLength(0);

    const openDoc = makeOpenOutlineDoc();
    const openErrors = validateDocumentPiecesDoc(openDoc, evaluatePatternDocument(openDoc));
    expect(openErrors.some((e) => e.error.code === GeometryErrorCode.OpenOutline)).toBe(true);

    const crossDoc = makeSelfIntersectingDoc();
    const crossErrors = validateDocumentPiecesDoc(crossDoc, evaluatePatternDocument(crossDoc));
    expect(crossErrors.some((e) => e.error.code === GeometryErrorCode.SelfIntersection)).toBe(true);
  });

  it('duplicates_document_withFreshIds_preservingFormulasAndValues', () => {
    const skirt = createSkirtPracticeDocument();
    const copy = duplicateDocumentDoc(skirt);

    expect(copy.meta.title).toContain('복사본');
    expect(copy.pieces[0]?.id).not.toBe(skirt.pieces[0]?.id);
    expect(copy.variables[0]?.expression).toBe('(엉덩이둘레 + 전체여유량) / 4');
    const copyEval = evaluatePatternDocument(copy);
    expect(copyEval.scope.get('엉덩이선폭')).toBe(260);
  });

  it('renders_piecesWithModifiedHighlight_errorJump_unitToggle_andDuplicate', () => {
    const openDoc = makeOpenOutlineDoc();
    const evaluated = evaluatePatternDocument(openDoc);
    const errors = validateDocumentPiecesDoc(openDoc, evaluated);
    const onJump = vi.fn();
    const onToggleUnit = vi.fn();
    const onDuplicate = vi.fn();

    render(
      <Pieces
        document={openDoc}
        pieceErrors={errors}
        activePieceId="pc1"
        lastModifiedPieceId="pc1"
        showGuides={true}
        onSelectPiece={vi.fn()}
        onRenamePiece={vi.fn()}
        onMovePiece={vi.fn()}
        onSetCenterline={vi.fn()}
        onToggleGuides={vi.fn()}
        onToggleUnit={onToggleUnit}
        onDuplicateDocument={onDuplicate}
        onJumpToError={onJump}
      />,
    );

    expect(screen.getByText('수정됨')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /열린 외곽선 오류/ }));
    expect(onJump).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole('button', { name: '단위 전환 (mm/cm)' }));
    expect(onToggleUnit).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole('button', { name: '문서 복제' }));
    expect(onDuplicate).toHaveBeenCalledTimes(1);
  });
});
