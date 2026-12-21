import type { Id, PatternDocument } from '../model/document';

export function duplicateDocument(doc: PatternDocument, newId = (): Id => crypto.randomUUID()): PatternDocument {
  const copy = structuredClone(doc);
  const ids = new Map<Id, Id>();
  for (const item of [
    ...copy.dimensions,
    ...copy.variables,
    ...copy.pieces,
    ...copy.points,
    ...copy.segments,
    ...(copy.annotations ?? []),
  ]) {
    const id = newId();
    ids.set(item.id, id);
    item.id = id;
  }
  const remap = (id: Id) => ids.get(id) ?? id;
  for (const point of copy.points) point.pieceId = remap(point.pieceId);
  for (const segment of copy.segments) {
    segment.pieceId = remap(segment.pieceId);
    segment.pointIds = segment.pointIds.map(remap);
  }
  for (const piece of copy.pieces) {
    if (piece.centerlineSegmentId) piece.centerlineSegmentId = remap(piece.centerlineSegmentId);
    for (const step of piece.outline) step.segmentId = remap(step.segmentId);
  }
  for (const note of copy.annotations ?? []) {
    note.targetIds = note.targetIds.map(remap);
  }
  return copy;
}
