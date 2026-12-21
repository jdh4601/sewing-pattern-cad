import type { PatternDocument, PatternPoint, Segment } from './document';
import { DOCUMENT_FORMAT, DOCUMENT_VERSION } from './document';

function freePoint(id: string, x: number, y: number): PatternPoint {
  return { id, pieceId: 'square', x: { kind: 'free', value: x }, y: { kind: 'free', value: y } };
}

function outlineLine(id: string, from: string, to: string): Segment {
  return { id, pieceId: 'square', kind: 'line', role: 'outline', pointIds: [from, to] };
}

/** Task 01: a 100 mm square used to check scale on screen and in exports. */
export function createSquareDocument(): PatternDocument {
  return {
    format: DOCUMENT_FORMAT,
    version: DOCUMENT_VERSION,
    displayUnit: 'mm',
    meta: { title: '100 mm 사각형', practiceOnly: true, seamAllowanceIncluded: false },
    dimensions: [],
    variables: [],
    points: [
      freePoint('p1', 0, 0),
      freePoint('p2', 100, 0),
      freePoint('p3', 100, 100),
      freePoint('p4', 0, 100),
    ],
    segments: [
      outlineLine('s1', 'p1', 'p2'),
      outlineLine('s2', 'p2', 'p3'),
      outlineLine('s3', 'p3', 'p4'),
      outlineLine('s4', 'p4', 'p1'),
    ],
    pieces: [
      {
        id: 'square',
        name: '사각형',
        outline: ['s1', 's2', 's3', 's4'].map((segmentId) => ({ segmentId, reversed: false })),
        placement: { x: 0, y: 0 },
      },
    ],
    annotations: [],
  };
}
