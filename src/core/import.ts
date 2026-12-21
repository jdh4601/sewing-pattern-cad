import { isIdentifier } from './formula';
import { evaluateDocument } from './evaluate';
import { DOCUMENT_FORMAT, DOCUMENT_VERSION, type PatternDocument, type Result } from '../model/document';
import { migrateDocument } from './migrate';

export interface FileError {
  code: 'invalid-json' | 'unsupported-version' | 'invalid-document';
  message: string;
}

function record(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function coordinate(value: unknown) {
  if (!record(value)) return false;
  if (value.kind === 'free') return Number.isFinite(value.value);
  return value.kind === 'formula' && typeof value.expression === 'string' &&
    Number.isFinite(value.offset) && typeof value.locked === 'boolean';
}

function rows(value: unknown, check: (item: Record<string, unknown>) => boolean) {
  return Array.isArray(value) && value.every((item: unknown) => record(item) &&
    typeof item.id === 'string' && item.id.trim().length > 0 &&
    (item.label === undefined || typeof item.label === 'string') && check(item));
}

function sheetPoint(value: unknown): boolean {
  return record(value) && Number.isFinite(value.x) && Number.isFinite(value.y);
}

function annotation(note: Record<string, unknown>): boolean {
  return Array.isArray(note.path) && note.path.length >= 3 && note.path.every(sheetPoint) &&
    typeof note.text === 'string' &&
    typeof note.createdAt === 'string' && Number.isFinite(Date.parse(note.createdAt)) &&
    (note.status === 'open' || note.status === 'resolved') &&
    Array.isArray(note.targetIds) && note.targetIds.every((id: unknown) => typeof id === 'string');
}

function shape(d: Record<string, unknown>): d is Record<string, unknown> & PatternDocument {
  return d.format === DOCUMENT_FORMAT && d.version === DOCUMENT_VERSION &&
    (d.displayUnit === 'mm' || d.displayUnit === 'cm') &&
    record(d.meta) && typeof d.meta.title === 'string' && typeof d.meta.practiceOnly === 'boolean' &&
    typeof d.meta.seamAllowanceIncluded === 'boolean' &&
    rows(d.dimensions, x => typeof x.name === 'string' && Number.isFinite(x.value)) &&
    rows(d.variables, x => typeof x.name === 'string' && typeof x.expression === 'string') &&
    rows(d.points, p => typeof p.pieceId === 'string' && coordinate(p.x) && coordinate(p.y)) &&
    rows(d.segments, s => typeof s.pieceId === 'string' && (s.kind === 'line' || s.kind === 'spline') &&
      (s.role === 'guide' || s.role === 'centerline' || s.role === 'outline') &&
      Array.isArray(s.pointIds) && s.pointIds.every((id: unknown) => typeof id === 'string')) &&
    rows(d.annotations, annotation) &&
    rows(d.pieces, p => typeof p.name === 'string' &&
      (p.centerlineSegmentId === undefined || typeof p.centerlineSegmentId === 'string') &&
      record(p.placement) &&
      Number.isFinite(p.placement.x) && Number.isFinite(p.placement.y) &&
      Array.isArray(p.outline) && p.outline.every((step: unknown) =>
        record(step) && typeof step.segmentId === 'string' && typeof step.reversed === 'boolean'));
}


function references(doc: PatternDocument): boolean {
  const fields = [...doc.dimensions, ...doc.variables];
  const items = [...fields, ...doc.pieces, ...doc.points, ...doc.segments, ...(doc.annotations ?? [])];
  if (new Set(items.map(item => item.id)).size !== items.length) return false;
  if (new Set(fields.map(field => field.name)).size !== fields.length) return false;
  if (fields.some(field => !isIdentifier(field.name))) return false;

  const pieces = new Set(doc.pieces.map(p => p.id));
  const points = new Map(doc.points.map(p => [p.id, p.pieceId]));
  const segments = new Map(doc.segments.map(s => [s.id, s.pieceId]));
  for (const point of doc.points) if (!pieces.has(point.pieceId)) return false;
  for (const { pointIds, kind, pieceId } of doc.segments) {
    if (pointIds.length < 2 || (kind === 'line' && pointIds.length !== 2)) return false;
    if (pointIds.some(id => points.get(id) !== pieceId)) return false;
  }
  for (const { outline, centerlineSegmentId, id } of doc.pieces) {
    if (centerlineSegmentId !== undefined && segments.get(centerlineSegmentId) !== id) return false;
    if (outline.some(step => segments.get(step.segmentId) !== id)) return false;
  }
  return true;
}

export function loadDocument(json: unknown): Result<PatternDocument, FileError> {
  let data: unknown;
  try {
    data = typeof json === 'string' ? JSON.parse(json) : structuredClone(json);
  } catch {
    return { ok: false, error: { code: 'invalid-json', message: '파일을 읽을 수 없습니다.' } };
  }
  if (record(data)) data = migrateDocument(data);
  if (record(data) && data.format === DOCUMENT_FORMAT && data.version !== DOCUMENT_VERSION) {
    return { ok: false, error: { code: 'unsupported-version', message: '지원하지 않는 파일 버전입니다.' } };
  }
  if (!record(data) || !shape(data) || !references(data)) {
    return { ok: false, error: { code: 'invalid-document', message: '파일 형식이 올바르지 않습니다.' } };
  }
  const problem = evaluateDocument(data).errors[0];
  if (problem) return { ok: false, error: { code: 'invalid-document', message: problem.error.message } };
  return { ok: true, value: data };
}

export function parseDocument(json: string): Result<PatternDocument, FileError> {
  return loadDocument(json);
}
