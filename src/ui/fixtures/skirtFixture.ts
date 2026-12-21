import type { PatternDocument, PatternPoint, Piece, Segment } from '../../model/document';
import {
  DOCUMENT_FORMAT,
  DOCUMENT_VERSION,
  SegmentKind,
  SegmentRole,
} from '../../model/document';

function freePt(id: string, pieceId: string, label: string, x: number, y: number): PatternPoint {
  return {
    id,
    pieceId,
    label,
    x: { kind: 'free', value: x },
    y: { kind: 'free', value: y },
  };
}

function formulaPt(
  id: string,
  pieceId: string,
  label: string,
  xExpr: string,
  yExpr: string,
): PatternPoint {
  return {
    id,
    pieceId,
    label,
    x: { kind: 'formula', expression: xExpr, offset: 0, locked: false },
    y: { kind: 'formula', expression: yExpr, offset: 0, locked: false },
  };
}

function makeSkirtPieceParts(prefix: 'f' | 'b', pieceId: string, pieceName: string, offsetX: number): {
  points: PatternPoint[];
  segments: Segment[];
  piece: Piece;
} {
  const waistCenter = `${prefix}-waist-center`;
  const waistSide = `${prefix}-waist-side`;
  const hipCenter = `${prefix}-hip-center`;
  const hipSide = `${prefix}-hip-side`;
  const hemSide = `${prefix}-hem-side`;
  const hemMid = `${prefix}-hem-mid`;
  const hemCenter = `${prefix}-hem-center`;

  const points: PatternPoint[] = [
    freePt(waistCenter, pieceId, `${pieceName} 허리 중심`, 0, 0),
    formulaPt(waistSide, pieceId, `${pieceName} 허리 옆점`, '엉덩이선폭', '0'),
    formulaPt(hipCenter, pieceId, `${pieceName} 엉덩이 중심`, '0', '엉덩이길이'),
    formulaPt(hipSide, pieceId, `${pieceName} 엉덩이 옆점`, '엉덩이선폭', '엉덩이길이'),
    formulaPt(hemSide, pieceId, `${pieceName} 밑단 옆점`, '엉덩이선폭 + 15', '치마길이'),
    formulaPt(hemMid, pieceId, `${pieceName} 밑단 중간점`, '엉덩이선폭 * 0.5', '치마길이 + 8'),
    formulaPt(hemCenter, pieceId, `${pieceName} 밑단 중심`, '0', '치마길이'),
  ];

  const segWaist = `${prefix}-seg-waist`;
  const segSide = `${prefix}-seg-side`;
  const segHem = `${prefix}-seg-hem`;
  const segCenter = `${prefix}-seg-center`;
  const segHipGuide = `${prefix}-seg-hip-guide`;

  const segments: Segment[] = [
    {
      id: segWaist,
      pieceId,
      kind: SegmentKind.Line,
      role: SegmentRole.Outline,
      pointIds: [waistCenter, waistSide],
    },
    {
      id: segSide,
      pieceId,
      kind: SegmentKind.Spline,
      role: SegmentRole.Outline,
      pointIds: [waistSide, hipSide, hemSide],
    },
    {
      id: segHem,
      pieceId,
      kind: SegmentKind.Spline,
      role: SegmentRole.Outline,
      pointIds: [hemSide, hemMid, hemCenter],
    },
    {
      id: segCenter,
      pieceId,
      kind: SegmentKind.Line,
      role: SegmentRole.Centerline,
      pointIds: [hemCenter, waistCenter],
    },
    {
      id: segHipGuide,
      pieceId,
      kind: SegmentKind.Line,
      role: SegmentRole.Guide,
      pointIds: [hipCenter, hipSide],
    },
  ];

  const piece: Piece = {
    id: pieceId,
    name: pieceName,
    outline: [
      { segmentId: segWaist, reversed: false },
      { segmentId: segSide, reversed: false },
      { segmentId: segHem, reversed: false },
      { segmentId: segCenter, reversed: false },
    ],
    placement: { x: offsetX, y: 0 },
    centerlineSegmentId: segCenter,
  };

  return { points, segments, piece };
}

/**
 * PRD §2 & PLAN §1 practice pattern: elastic skirt front & back halves.
 * Hip width = (엉덩이둘레 + 전체여유량) / 4 = (960 + 80) / 4 = 260 mm.
 */
export function createSkirtPracticeDocument(): PatternDocument {
  const front = makeSkirtPieceParts('f', 'front', '앞판', 0);
  const back = makeSkirtPieceParts('b', 'back', '뒤판', 340);

  return {
    format: DOCUMENT_FORMAT,
    version: DOCUMENT_VERSION,
    displayUnit: 'mm',
    meta: {
      title: '고무줄 치마 (연습용)',
      practiceOnly: true,
      seamAllowanceIncluded: false,
    },
    dimensions: [
      { id: 'dim-hip', name: '엉덩이둘레', value: 960, label: '엉덩이둘레' },
      { id: 'dim-ease', name: '전체여유량', value: 80, label: '전체여유량' },
      { id: 'dim-hip-depth', name: '엉덩이길이', value: 180, label: '엉덩이길이' },
      { id: 'dim-length', name: '치마길이', value: 600, label: '치마길이' },
    ],
    variables: [
      {
        id: 'var-hip-width',
        name: '엉덩이선폭',
        expression: '(엉덩이둘레 + 전체여유량) / 4',
        label: '반쪽 한 장 엉덩이선 폭',
      },
    ],
    points: [...front.points, ...back.points],
    segments: [...front.segments, ...back.segments],
    pieces: [front.piece, back.piece],
  };
}
