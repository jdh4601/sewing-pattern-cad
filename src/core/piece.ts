import type { EvaluatedDocument, GeometryError, Id, PatternDocument, Result, Vec2 } from '../model/document';
import { missing, segmentPolyline } from './segment';
import { distance } from './geometry';

function gap(at?: Vec2): Result<never, GeometryError> {
  return { ok: false, error: { code: 'open-outline', message: '외곽선이 끊어져 있습니다.', at } };
}

/** Local coordinates, with the first vertex repeated at the end. */
export function buildPieceLoop(
  doc: PatternDocument, evaluated: EvaluatedDocument, pieceId: Id, tolerance = 0.005,
): Result<Vec2[], GeometryError> {
  const piece = doc.pieces.find(p => p.id === pieceId);
  if (!piece) return missing();
  const segments = new Map(doc.segments.map(segment => [segment.id, segment]));
  const loop: Vec2[] = [];
  for (const step of piece.outline) {
    const segment = segments.get(step.segmentId);
    if (!segment || segment.pieceId !== pieceId) return missing();
    const path = segmentPolyline(segment, evaluated, tolerance);
    if (!path.ok) return path;
    const vertices = step.reversed ? path.value.reverse() : path.value;
    const previous = loop.at(-1);
    if (previous && distance(previous, vertices[0]!) > 1e-8) return gap(previous);
    for (let i = previous ? 1 : 0; i < vertices.length; i++) loop.push(vertices[i]!);
  }
  const end = loop.at(-1);
  if (!end || distance(end, loop[0]!) > 1e-8) return gap(end);
  loop[loop.length - 1] = loop[0]!;
  return { ok: true, value: loop };
}
