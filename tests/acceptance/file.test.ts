import { describe, expect, it } from 'vitest';
import skirt from '../../fixtures/skirt.pattern.json';
import { createSquareDocument } from '../../src/model/samples';
import { format, patternImport } from './coreContracts';

describe.skipIf(!patternImport)('opening saved pattern documents', () => {
  it('loads a v1 practice file with its piece placement and shared references intact', () => {
    if (!patternImport) throw new Error('Missing document import');
    const result = patternImport.loadDocument(JSON.stringify(skirt));
    expect(result).toEqual({ ok: true, value: skirt });
  });

  it.each([
    ['unsupported-version', JSON.stringify({ ...skirt, version: skirt.version + 1 })],
    ['invalid-json', '{"format":"sewing-pattern-cad",'],
    ['invalid-document', JSON.stringify({ ...skirt, points: [{ id: 'broken', x: null }] })],
    ['invalid-document', JSON.stringify({
      ...skirt, segments: skirt.segments.map((segment) => ({ ...segment, pointIds: ['missing', 'back-hip'] })),
    })],
  ])('rejects %s without yielding a replacement document', (code, file) => {
    if (!patternImport) throw new Error('Missing document import');
    const result = patternImport.loadDocument(file);
    expect(result).toMatchObject({ ok: false, error: { code } });
    expect(result).not.toHaveProperty('value');
  });
});

it.skipIf(!format)('round-trips a repairable open outline and keeps its references', () => {
  if (!format) throw new Error('Missing file format');
  const document = createSquareDocument();
  const piece = document.pieces[0];
  if (!piece) throw new Error('Missing square');
  piece.outline.pop();
  const saved = format.serializeDocument(document);
  expect(format.parseDocument(saved)).toEqual({ ok: true, value: document });
});
