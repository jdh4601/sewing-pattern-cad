import { describe, expect, it } from 'vitest';
import skirt from '../../fixtures/skirt.pattern.json';
import { serializeDocument } from '../../src/core/format';
import { loadDocument, parseDocument } from '../../src/core/import';
import { createSquareDocument } from '../../src/model/samples';

describe('opening saved pattern documents', () => {
  it('loads a v1 practice file with its piece placement and shared references intact', () => {
    const result = loadDocument(JSON.stringify(skirt));
    expect(result).toEqual({ ok: true, value: { ...skirt, version: 2, annotations: [] } });
  });

  it.each([
    ['unsupported-version', JSON.stringify({ ...skirt, version: 3 })],
    ['invalid-json', '{"format":"sewing-pattern-cad",'],
    ['invalid-document', JSON.stringify({ ...skirt, points: [{ id: 'broken', x: null }] })],
    ['invalid-document', JSON.stringify({
      ...skirt, segments: skirt.segments.map((segment) => ({ ...segment, pointIds: ['missing', 'back-hip'] })),
    })],
  ])('rejects %s without yielding a replacement document', (code, file) => {
    const result = loadDocument(file);
    expect(result).toMatchObject({ ok: false, error: { code } });
    expect(result).not.toHaveProperty('value');
  });
});

it('round-trips a repairable open outline and keeps its references', () => {
  const document = createSquareDocument();
  const piece = document.pieces[0];
  if (!piece) throw new Error('Missing square');
  piece.outline.pop();
  const saved = serializeDocument(document);
  expect(parseDocument(saved)).toEqual({ ok: true, value: document });
});
