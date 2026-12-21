import { describe, expect, it } from 'vitest';
import { evaluateDocument } from '../../src/core/evaluate';
import type { PatternDocument, Vec2 } from '../../src/model/document';
import { createSquareDocument } from '../../src/model/samples';
import { pieces } from './coreContracts';

function validateSquare(document: PatternDocument) {
  if (!pieces) throw new Error('Missing piece validator');
  return pieces.validatePiece(document, evaluateDocument(document), 'square');
}

function changeSquare(points: readonly Vec2[]): PatternDocument {
  const document = createSquareDocument();
  document.points = document.points.map((point, index) => {
    const coordinate = points[index];
    if (!coordinate) throw new Error('Square requires four coordinates');
    return { ...point, x: { kind: 'free', value: coordinate.x }, y: { kind: 'free', value: coordinate.y } };
  });
  return document;
}

describe.skipIf(!pieces)('piece outline validation', () => {
  it('accepts a closed outline that uses a reversed segment', () => {
    const document = createSquareDocument();
    const piece = document.pieces[0];
    const first = document.segments[0];
    if (!piece || !first) throw new Error('Missing square');
    first.pointIds.reverse();
    piece.outline = piece.outline.map((step) =>
      step.segmentId === first.id ? { ...step, reversed: true } : step);
    expect(validateSquare(document)).toEqual({ ok: true, value: [
      { x: 0, y: 0 }, { x: 100, y: 0 }, { x: 100, y: 100 }, { x: 0, y: 100 }, { x: 0, y: 0 },
    ] });
  });

  it('rejects a broken outline and reports the gap location', () => {
    const document = createSquareDocument();
    const piece = document.pieces[0];
    if (!piece) throw new Error('Missing square');
    piece.outline = piece.outline.filter(({ segmentId }) => segmentId !== 's3');
    const result = validateSquare(document);
    expect(result).toMatchObject({ ok: false, error: { code: 'open-outline' } });
    if (result.ok) throw new Error('Expected an outline error');
    expect([{ x: 100, y: 100 }, { x: 0, y: 100 }]).toContainEqual(result.error.at);
  });

  it('rejects a self-intersecting outline and identifies the crossing', () => {
    const document = changeSquare([
      { x: 0, y: 0 }, { x: 100, y: 100 }, { x: 20, y: 100 }, { x: 80, y: 0 },
    ]);
    const result = validateSquare(document);
    expect(result).toMatchObject({
      ok: false, error: { code: 'self-intersection', at: { x: 50, y: 50 } },
    });
  });

  it('retains an open guide without treating it as part of the closed outline', () => {
    const document = createSquareDocument();
    document.segments.push({ id: 'guide', pieceId: 'square', kind: 'line', role: 'guide', pointIds: ['p1', 'p3'] });
    expect(validateSquare(document)).toEqual(validateSquare(createSquareDocument()));
    expect(validateSquare(document).ok).toBe(true);
  });
});
