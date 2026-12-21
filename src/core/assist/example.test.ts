import { readFileSync } from 'node:fs';

import { describe, expect, it } from 'vitest';

import type { PatternDocument } from '../../model/document';
import { createSquareDocument } from '../../model/samples';
import { evaluateDocument } from '../evaluate';
import { parseDocument } from '../import';
import { exampleRequestFor } from './example';
import { selectInLasso } from './lasso';
import { AssistElementKind } from './types';

function loadSkirtFixture(): PatternDocument {
  const text = new TextDecoder().decode(readFileSync('fixtures/skirt.pattern.json'));
  const loaded = parseDocument(text);
  if (!loaded.ok) throw new Error(loaded.error.message);
  return loaded.value;
}

describe('exampleRequestFor', () => {
  it('returns a Korean outward example fitting a selected named point', () => {
    const doc = loadSkirtFixture();
    const hemSide = doc.points.find(p => p.label?.includes('밑단') && p.label?.includes('옆'));
    expect(hemSide).toBeDefined();

    const example = exampleRequestFor(
      {
        targets: [
          {
            kind: AssistElementKind.Point,
            id: hemSide!.id,
            pieceId: hemSide!.pieceId,
            description: '앞판 · 밑단 옆점 · 수식점',
          },
        ],
      },
      doc,
    );

    expect(example).toBe('밑단 옆점을 5 mm 바깥으로');
    expect(example).not.toContain('960');
  });

  it('suggests unlocking or Y-axis motion when a selected point has a locked X axis', () => {
    const doc = createSquareDocument();
    doc.points[1] = {
      ...doc.points[1]!,
      label: '허리 옆점',
      x: { kind: 'formula', expression: '100', offset: 0, locked: true },
      y: { kind: 'formula', expression: '0', offset: 0, locked: false },
    };

    const yMove = exampleRequestFor(
      {
        targets: [
          { kind: AssistElementKind.Point, id: 'p2', pieceId: 'piece-1', description: '사각형 · 허리 옆점 · 수식점' },
        ],
      },
      doc,
    );
    expect(yMove).toContain('허리 옆점');
    expect(yMove).toContain('아래로');

    doc.points[1] = {
      ...doc.points[1]!,
      y: { kind: 'formula', expression: '0', offset: 0, locked: true },
    };
    const unlock = exampleRequestFor(
      {
        targets: [
          { kind: AssistElementKind.Point, id: 'p2', pieceId: 'piece-1', description: '사각형 · 허리 옆점 · 수식점' },
        ],
      },
      doc,
    );
    expect(unlock).toContain('잠금');
  });

  it('returns a length-match example when only a segment is selected on a multi-piece pattern', () => {
    const doc = loadSkirtFixture();
    const frontSide = doc.segments.find(s => s.pieceId === doc.pieces[0]!.id && s.role === 'outline');
    expect(frontSide).toBeDefined();

    const example = exampleRequestFor(
      {
        targets: [
          {
            kind: AssistElementKind.Segment,
            id: frontSide!.id,
            pieceId: frontSide!.pieceId,
            description: '앞판 · 외곽선 · 곡선',
          },
        ],
      },
      doc,
    );

    expect(example).toContain('길이');
    expect(example).toContain('뒤판');
  });

  it('handles empty selection with nearestSuggestion or nothing selected', () => {
    const doc = createSquareDocument();
    const evaluated = evaluateDocument(doc);
    const nearOnly = selectInLasso(doc, evaluated, [{ x: 130, y: 50 }]);

    expect(exampleRequestFor(nearOnly, doc).length).toBeGreaterThan(0);
    expect(exampleRequestFor({ targets: [] }, doc).length).toBeGreaterThan(0);
  });
});
