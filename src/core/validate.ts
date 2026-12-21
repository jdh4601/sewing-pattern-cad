import type { DocumentError, EvaluatedDocument, GeometryError, Id, PatternDocument, Result, Vec2 } from '../model/document';
import { buildPieceLoop } from './piece';

const cross = (a: Vec2, b: Vec2) => a.x * b.y - a.y * b.x;
const minus = (a: Vec2, b: Vec2) => ({ x: a.x - b.x, y: a.y - b.y });
const dot = (a: Vec2, b: Vec2) => a.x * b.x + a.y * b.y;

function crossing(a: Vec2, b: Vec2, c: Vec2, d: Vec2): Vec2 | undefined {
  const u = minus(b, a), v = minus(d, c), w = minus(c, a);
  const determinant = cross(u, v);
  if (determinant === 0) {
    if (cross(w, u) !== 0) return;
    const s = dot(w, u), t = dot(minus(d, a), u);
    if (Math.max(s, t) < 0 || Math.min(s, t) > dot(u, u)) return;
    if (Math.min(s, t) <= 0) return a;
    return s < t ? c : d;
  }
  const s = cross(w, v) / determinant, t = cross(w, u) / determinant;
  if (s < 0 || s > 1 || t < 0 || t > 1) return;
  return { x: a.x + s * u.x, y: a.y + s * u.y };
}

/** Check adjacent reversals separately from nonadjacent crossings and touches. */
export function selfIntersection(loop: readonly Vec2[]): Vec2 | undefined {
  const n = loop.length - 1;
  for (let i = 0; i < n; i++) {
    const a = loop[i]!, b = loop[i + 1]!, c = loop[(i + 2) % n]!;
    const incoming = minus(b, a), outgoing = minus(c, b);
    if (!dot(incoming, incoming)) return a;
    if (cross(incoming, outgoing) === 0 && dot(incoming, outgoing) < 0) return b;
  }
  const edges = loop.slice(1).map((b, index) => {
    const a = loop[index]!;
    return { a, b, index, left: Math.min(a.x, b.x), right: Math.max(a.x, b.x) };
  }).sort((a, b) => a.left - b.left);
  for (const [i, edge] of edges.entries()) {
    for (let j = i + 1; j < n; j++) {
      const other = edges[j]!;
      if (other.left > edge.right) break;
      const apart = Math.abs(edge.index - other.index);
      if (apart === 1 || apart === n - 1) continue;
      const at = crossing(edge.a, edge.b, other.a, other.b);
      if (at) return at;
    }
  }
}

export function validatePiece(
  doc: PatternDocument, evaluated: EvaluatedDocument, pieceId: Id,
): Result<Vec2[], GeometryError> {
  const loop = buildPieceLoop(doc, evaluated, pieceId);
  if (!loop.ok) return loop;
  const at = selfIntersection(loop.value);
  return at ? { ok: false, error: { code: 'self-intersection', at, message: '외곽선이 겹치거나 교차합니다.' } } : loop;
}

export function validateDocumentPieces(doc: PatternDocument, evaluated: EvaluatedDocument): DocumentError[] {
  const errors: DocumentError[] = [];
  for (const { id } of doc.pieces) {
    const result = validatePiece(doc, evaluated, id);
    if (!result.ok) errors.push({ field: { kind: 'piece', id }, error: result.error });
  }
  return errors;
}
