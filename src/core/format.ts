import type { PatternDocument } from '../model/document';

export { loadDocument, parseDocument } from './import';

// A fixed key order also excludes transient UI state and evaluation caches.
const keys = [
  'format', 'version', 'displayUnit', 'meta', 'title', 'practiceOnly', 'seamAllowanceIncluded',
  'dimensions', 'variables', 'points', 'segments', 'pieces', 'id', 'name', 'label', 'pieceId',
  'x', 'y', 'kind', 'value', 'expression', 'offset', 'locked', 'role', 'pointIds',
  'outline', 'segmentId', 'reversed', 'placement', 'centerlineSegmentId',
];

export function serializeDocument(doc: PatternDocument): string {
  return JSON.stringify(doc, keys, 2) + '\n';
}
