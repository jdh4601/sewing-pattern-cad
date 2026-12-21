import { describe, expect, it } from 'vitest';
import skirtV2 from '../../../fixtures/skirt.v2.pattern.json';
import { serializeDocument } from '../../../src/core/format';
import { loadDocument, parseDocument } from '../../../src/core/import';
import { NotImplementedError } from '../../../src/core/notImplemented';
import { DOCUMENT_FORMAT, DOCUMENT_VERSION, type Annotation, type PatternDocument } from '../../../src/model/document';
import { loadEvalSuite, loadPracticeSkirt } from './helpers';

const KOREAN_CHAR = /[가-힣]/;

describe('practice skirt labels and v2 fixture', () => {
  it('gives every point in the v1 skirt fixture a meaningful Korean label', () => {
    const doc = loadPracticeSkirt();
    expect(doc.points).toHaveLength(12);
    const labels = doc.points.map((point) => point.label);
    for (const label of labels) {
      expect(typeof label).toBe('string');
      expect(label).toMatch(KOREAN_CHAR);
    }
    expect(new Set(labels).size).toBe(doc.points.length);
    expect(doc.points.find((p) => p.id === 'front-hip')?.label).toBe('앞판 엉덩이 옆점');
  });

  it('provides a structurally valid v2 skirt fixture with open and resolved annotations', () => {
    expect(skirtV2.format).toBe(DOCUMENT_FORMAT);
    expect(skirtV2.version).toBe(2);
    expect(skirtV2.points).toHaveLength(12);
    for (const point of skirtV2.points) {
      expect(point.label).toMatch(KOREAN_CHAR);
    }

    const annotations = skirtV2.annotations as readonly Annotation[];
    expect(annotations.length).toBeGreaterThanOrEqual(2);
    expect(annotations.some((note) => note.status === 'open')).toBe(true);
    expect(annotations.some((note) => note.status === 'resolved')).toBe(true);

    const pointIds = new Set(skirtV2.points.map((p) => p.id));
    for (const note of annotations) {
      expect(note.id.length).toBeGreaterThan(0);
      expect(note.text.trim().length).toBeGreaterThan(0);
      expect(note.path.length).toBeGreaterThanOrEqual(3);
      expect(Number.isNaN(Date.parse(note.createdAt))).toBe(false);
      expect(note.targetIds.length).toBeGreaterThanOrEqual(1);
      for (const targetId of note.targetIds) {
        expect(pointIds.has(targetId)).toBe(true);
      }
    }
  });

  it('migrates v1 documents to v2 and round-trips v2 annotations (task 23)', () => {
    if ((DOCUMENT_VERSION as number) < 2) {
      throw new NotImplementedError('v2 document migration (task 23)');
    }
    const migrated = loadDocument(loadPracticeSkirt());
    expect(migrated.ok).toBe(true);
    if (!migrated.ok) return;
    expect(migrated.value.version).toBe(2);
    expect(migrated.value.annotations).toEqual([]);

    const loadedV2 = loadDocument(skirtV2);
    expect(loadedV2.ok).toBe(true);
    if (!loadedV2.ok) return;
    expect(loadedV2.value.annotations).toEqual(skirtV2.annotations);

    const roundTripped = parseDocument(serializeDocument(loadedV2.value));
    expect(roundTripped).toEqual({ ok: true, value: loadedV2.value });

    const unsupported = loadDocument(JSON.stringify({ ...(skirtV2 as unknown as PatternDocument), version: 99 }));
    expect(unsupported).toMatchObject({ ok: false, error: { code: 'unsupported-version' } });
  });
});

describe('assist-eval.json integrity (PRD §7.4)', () => {
  it('contains 20 valid requests (12 clear, 6 ambiguous, 2 impossible) referencing existing elements', () => {
    const suite = loadEvalSuite();
    const doc = loadPracticeSkirt();
    const pointIds = new Set(doc.points.map((p) => p.id));
    const segmentIds = new Set(doc.segments.map((s) => s.id));
    const dimIds = new Set(doc.dimensions.map((d) => d.id));
    const elementIds = new Set([...pointIds, ...segmentIds]);

    expect(suite.cases).toHaveLength(20);
    expect(suite.cases.filter((c) => c.category === 'clear')).toHaveLength(12);
    expect(suite.cases.filter((c) => c.category === 'ambiguous')).toHaveLength(6);
    expect(suite.cases.filter((c) => c.category === 'impossible')).toHaveLength(2);
    expect(new Set(suite.cases.map((c) => c.id)).size).toBe(20);

    for (const item of suite.cases) {
      expect(item.request.trim().length).toBeGreaterThan(0);
      expect(item.lasso.length).toBeGreaterThanOrEqual(3);
      for (const targetId of item.expectedTargetIds) {
        expect(elementIds.has(targetId)).toBe(true);
      }
      if (item.category === 'clear') {
        expect(item.expectedOutcome).toBe('commands');
        expect(item.expectedCommands?.length).toBeGreaterThanOrEqual(1);
      }
      if (item.category === 'ambiguous') {
        expect(item.expectedOutcome).toBe('question');
        expect(item.clarificationScript?.length).toBeGreaterThanOrEqual(1);
        expect(item.clarificationScript?.length).toBeLessThanOrEqual(2);
        expect(item.resolvedCommands?.length).toBeGreaterThanOrEqual(1);
      }
      if (item.category === 'impossible') {
        expect(item.expectedOutcome).toBe('cannot');
        expect(item.expectedReason).toMatch(KOREAN_CHAR);
      }
      for (const cmd of [...(item.expectedCommands ?? []), ...(item.resolvedCommands ?? [])]) {
        if ('pointId' in cmd) expect(pointIds.has(cmd.pointId)).toBe(true);
        if ('dimensionId' in cmd) expect(dimIds.has(cmd.dimensionId)).toBe(true);
        if ('segmentId' in cmd) expect(segmentIds.has(cmd.segmentId)).toBe(true);
        if ('referenceSegmentId' in cmd) expect(segmentIds.has(cmd.referenceSegmentId)).toBe(true);
      }
    }
  });
});
