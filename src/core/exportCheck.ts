import type {
  DocumentError, EvaluatedDocument, GeometryError, Id, PatternDocument, Piece, Result, SegmentRole, Vec2,
} from '../model/document';
import { evaluateDocument } from './evaluate';
import { segmentPolyline } from './segment';
import { validatePiece } from './validate';

export type ExportBlockReason = DocumentError;
export interface ExportPiece {
  piece: Piece;
  loop: Vec2[];
  lines: { role: SegmentRole; points: Vec2[] }[];
}

function relevant(doc: PatternDocument, ids: Set<Id>, { field }: DocumentError) {
  switch (field.kind) {
    case 'piece': return ids.has(field.id);
    case 'variable': return true;
    case 'point': return doc.points.some(p => p.id === field.id && ids.has(p.pieceId));
    case 'segment': return doc.segments.some(s => s.id === field.id && ids.has(s.pieceId));
  }
}

function inspect(doc: PatternDocument, supplied: EvaluatedDocument, pieceIds: readonly Id[]) {
  // The editor may still be displaying the last successful evaluation.
  const evaluated = evaluateDocument(doc);
  const ids = new Set(pieceIds);
  const pieces: ExportPiece[] = [];
  const reasons = evaluated.errors.filter(e => relevant(doc, ids, e));
  if (!reasons.length) reasons.push(...supplied.errors.filter(e => relevant(doc, ids, e)));
  if (!ids.size) ids.add('');
  for (const id of ids) {
    const piece = doc.pieces.find(p => p.id === id);
    const field = { kind: 'piece', id } as const;
    if (!piece) {
      reasons.push({ field, error: { code: 'missing-reference', message: '출력할 조각을 선택하세요.' } });
      continue;
    }
    const loop = validatePiece(doc, evaluated, id);
    if (!loop.ok) {
      reasons.push({ field, error: loop.error });
      continue;
    }
    const lines: ExportPiece['lines'] = [];
    for (const segment of doc.segments) {
      if (segment.pieceId !== id || segment.role === 'outline') continue;
      const path = segmentPolyline(segment, evaluated, 0.005);
      if (!path.ok) reasons.push({ field: { kind: 'segment', id: segment.id }, error: path.error });
      else lines.push({ role: segment.role, points: path.value });
    }
    pieces.push({ piece, loop: loop.value, lines });
  }
  return { pieces, reasons };
}

export function checkExportReadiness(
  doc: PatternDocument, evaluated: EvaluatedDocument, pieceIds: readonly Id[],
) {
  const { reasons } = inspect(doc, evaluated, pieceIds);
  return { ok: !reasons.length, reasons };
}

export function prepareExport(
  doc: PatternDocument, evaluated: EvaluatedDocument, pieceIds: readonly Id[],
): Result<ExportPiece[], GeometryError> {
  const { pieces, reasons } = inspect(doc, evaluated, pieceIds);
  const first = reasons[0]?.error;
  if (!first) return { ok: true, value: pieces };
  switch (first.code) {
    case 'missing-reference': case 'duplicate-point': case 'open-outline': case 'self-intersection':
      return { ok: false, error: first };
    default:
      return { ok: false, error: { code: 'missing-reference', message: first.message } };
  }
}
