import { readFileSync } from 'node:fs';

import { DOCUMENT_VERSION, type Annotation, type PatternDocument } from '../model/document';
import { createSquareDocument } from '../model/samples';
import { serializeDocument } from './format';
import { loadDocument, parseDocument } from './import';
import { migrateDocument } from './migrate';

const note: Annotation = {
  id: 'note-1',
  path: [
    { x: 10, y: 10 },
    { x: 30, y: 12 },
    { x: 20, y: 30 },
  ],
  text: '여기 5 mm 바깥으로',
  createdAt: '2026-12-21T09:00:00.000Z',
  status: 'open',
  targetIds: ['p1'],
};

function v1Json(): Record<string, unknown> {
  const { annotations, ...rest } = createSquareDocument();
  void annotations;
  return { ...rest, version: 1 };
}

describe('document version', () => {
  it('is 2 for newly created documents', () => {
    expect(DOCUMENT_VERSION).toBe(2);
    expect(createSquareDocument().annotations).toEqual([]);
  });
});

describe('migrateDocument', () => {
  it('turns a version 1 record into version 2 with empty annotations', () => {
    const migrated = migrateDocument(v1Json());
    expect(migrated).toMatchObject({ version: 2, annotations: [] });
  });

  it('does not mutate its input', () => {
    const input = v1Json();
    const snapshot = structuredClone(input);
    migrateDocument(input);
    expect(input).toEqual(snapshot);
  });

  it('leaves a version 2 record unchanged', () => {
    const current = createSquareDocument();
    expect(migrateDocument({ ...current })).toEqual(current);
  });

  it('leaves unknown versions for the loader to refuse', () => {
    expect(migrateDocument({ ...v1Json(), version: 3 })).toMatchObject({ version: 3 });
  });
});

describe('loadDocument with versions', () => {
  it('opens a version 1 file as version 2', () => {
    const result = parseDocument(JSON.stringify(v1Json()));
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.value.version).toBe(2);
      expect(result.value.annotations).toEqual([]);
    }
  });

  it('opens the shipped version 1 skirt fixture and saves it as version 2', () => {
    const text = new TextDecoder().decode(readFileSync('fixtures/skirt.pattern.json'));
    const result = parseDocument(text);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.value.version).toBe(2);
    expect(JSON.parse(serializeDocument(result.value))).toMatchObject({ version: 2, annotations: [] });
  });

  it('refuses versions other than 1 and 2', () => {
    for (const version of [0, 3, 99]) {
      expect(loadDocument({ ...v1Json(), version })).toMatchObject({
        ok: false,
        error: { code: 'unsupported-version' },
      });
    }
  });

  it('refuses a version 2 file without an annotations list', () => {
    expect(loadDocument({ ...v1Json(), version: 2 })).toMatchObject({
      ok: false,
      error: { code: 'invalid-document' },
    });
  });
});

describe('annotation round trip', () => {
  it('saves and reloads notes unchanged', () => {
    const doc: PatternDocument = { ...createSquareDocument(), annotations: [note] };
    const text = serializeDocument(doc);
    expect(parseDocument(text)).toEqual({ ok: true, value: doc });
    expect(serializeDocument(doc)).toBe(text);
  });

  it('keeps resolved status and an empty target list', () => {
    const resolved: Annotation = { ...note, id: 'note-2', status: 'resolved', targetIds: [] };
    const doc: PatternDocument = { ...createSquareDocument(), annotations: [note, resolved] };
    expect(parseDocument(serializeDocument(doc))).toEqual({ ok: true, value: doc });
  });

  it.each([
    ['missing id', { ...note, id: '' }],
    ['path too short', { ...note, path: [{ x: 0, y: 0 }] }],
    ['non-finite path', { ...note, path: [{ x: 0, y: 0 }, { x: Number.NaN, y: 1 }, { x: 1, y: 1 }] }],
    ['text not a string', { ...note, text: 5 }],
    ['unknown status', { ...note, status: 'done' }],
    ['targetIds not strings', { ...note, targetIds: [1] }],
    ['bad timestamp', { ...note, createdAt: 'yesterday' }],
  ])('refuses a malformed note: %s', (_name, bad) => {
    const doc = { ...createSquareDocument(), annotations: [bad] };
    expect(loadDocument(JSON.parse(JSON.stringify(doc))).ok).toBe(false);
  });

  it('refuses duplicate note ids', () => {
    const doc = { ...createSquareDocument(), annotations: [note, { ...note }] };
    expect(loadDocument(structuredClone(doc)).ok).toBe(false);
  });

  it('serializes a document with omitted optional annotations as an empty list', () => {
    const { annotations: _omitted, ...withoutNotes } = createSquareDocument();
    void _omitted;
    const text = serializeDocument(withoutNotes);
    expect(parseDocument(text)).toEqual({ ok: true, value: { ...withoutNotes, annotations: [] } });
  });
});
