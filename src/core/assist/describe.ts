import {
  SegmentKind,
  SegmentRole,
  type EvaluatedDocument,
  type Id,
  type PatternDocument,
  type PatternPoint,
  type Segment,
} from '../../model/document';
import { AssistElementKind, type AssistElement } from './types';

export interface PieceBounds {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
}

const ROLE_LABELS: Record<SegmentRole, string> = {
  [SegmentRole.Outline]: '외곽선',
  [SegmentRole.Centerline]: '중심선',
  [SegmentRole.Guide]: '보조선',
};

const KIND_LABELS: Record<SegmentKind, string> = {
  [SegmentKind.Line]: '직선',
  [SegmentKind.Spline]: '곡선',
};

function formatSignedMm(value: number): string {
  const rounded = Math.round(value * 100) / 100;
  const sign = rounded > 0 ? '+' : '';
  return `${sign}${rounded} mm`;
}

export function buildPieceBoundsMap(
  document: PatternDocument,
  evaluated: EvaluatedDocument,
): Map<Id, PieceBounds> {
  const bounds = new Map<Id, PieceBounds>();
  for (const point of document.points) {
    const resolved = evaluated.points.get(point.id);
    if (!resolved) continue;
    const x = resolved.x.value;
    const y = resolved.y.value;
    const current = bounds.get(point.pieceId);
    if (!current) {
      bounds.set(point.pieceId, { minX: x, maxX: x, minY: y, maxY: y });
      continue;
    }
    current.minX = Math.min(current.minX, x);
    current.maxX = Math.max(current.maxX, x);
    current.minY = Math.min(current.minY, y);
    current.maxY = Math.max(current.maxY, y);
  }
  return bounds;
}

function relativePositionLabel(
  point: PatternPoint,
  evaluated: EvaluatedDocument,
  bounds: PieceBounds | undefined,
): string {
  const resolved = evaluated.points.get(point.id);
  if (!resolved || !bounds) return '점';
  const spanX = bounds.maxX - bounds.minX;
  const spanY = bounds.maxY - bounds.minY;
  const parts: string[] = [];
  if (spanX > 1e-6) {
    const rx = (resolved.x.value - bounds.minX) / spanX;
    parts.push(rx < 1 / 3 ? '왼쪽' : rx > 2 / 3 ? '오른쪽' : '가운데');
  }
  if (spanY > 1e-6) {
    const ry = (resolved.y.value - bounds.minY) / spanY;
    parts.push(ry < 1 / 3 ? '위' : ry > 2 / 3 ? '아래' : '중간');
  }
  return parts.length > 0 ? parts.join(' ') : '가운데';
}

export function pointShortName(
  point: PatternPoint,
  pieceName: string,
  evaluated: EvaluatedDocument,
  bounds: PieceBounds | undefined,
): string {
  const raw = point.label?.trim();
  if (raw) {
    const prefix = `${pieceName} `;
    return raw.startsWith(prefix) && raw.length > prefix.length ? raw.slice(prefix.length) : raw;
  }
  return relativePositionLabel(point, evaluated, bounds);
}

/**
 * Human-readable Korean description of a point for the model and UI.
 * Never includes body dimension values or absolute evaluated coordinates (PRD R17).
 */
export function describePoint(
  document: PatternDocument,
  evaluated: EvaluatedDocument,
  point: PatternPoint,
  boundsMap?: ReadonlyMap<Id, PieceBounds>,
): string {
  const piece = document.pieces.find(p => p.id === point.pieceId);
  const pieceName = piece?.name ?? '조각';
  const bounds = (boundsMap ?? buildPieceBoundsMap(document, evaluated)).get(point.pieceId);
  const name = pointShortName(point, pieceName, evaluated, bounds);
  const isFormula = point.x.kind === 'formula' || point.y.kind === 'formula';
  const parts = [pieceName, name, isFormula ? '수식점' : '자유점'];

  const offsets: string[] = [];
  if (point.x.kind === 'formula' && point.x.offset !== 0) offsets.push(`X ${formatSignedMm(point.x.offset)}`);
  if (point.y.kind === 'formula' && point.y.offset !== 0) offsets.push(`Y ${formatSignedMm(point.y.offset)}`);
  if (offsets.length > 0) parts.push(`보정 ${offsets.join(', ')}`);

  const locks: string[] = [];
  if (point.x.kind === 'formula' && point.x.locked) locks.push('X 잠김');
  if (point.y.kind === 'formula' && point.y.locked) locks.push('Y 잠김');
  if (locks.length > 0) parts.push(locks.join(', '));

  return parts.join(' · ');
}

/** Human-readable Korean description of a segment. Never includes dimension values (PRD R17). */
export function describeSegment(
  document: PatternDocument,
  evaluated: EvaluatedDocument,
  segment: Segment,
  boundsMap?: ReadonlyMap<Id, PieceBounds>,
): string {
  const piece = document.pieces.find(p => p.id === segment.pieceId);
  const pieceName = piece?.name ?? '조각';
  const bounds = (boundsMap ?? buildPieceBoundsMap(document, evaluated)).get(segment.pieceId);
  const firstId = segment.pointIds[0];
  const lastId = segment.pointIds.at(-1);
  const firstPt = document.points.find(p => p.id === firstId);
  const lastPt = document.points.find(p => p.id === lastId);
  const kindLabel = KIND_LABELS[segment.kind];
  const roleLabel = ROLE_LABELS[segment.role];

  if (firstPt && lastPt) {
    const startName = pointShortName(firstPt, pieceName, evaluated, bounds);
    const endName = pointShortName(lastPt, pieceName, evaluated, bounds);
    return `${pieceName} · ${roleLabel} · ${kindLabel} (${startName} → ${endName})`;
  }
  return `${pieceName} · ${roleLabel} · ${kindLabel}`;
}

export function toPointElement(
  document: PatternDocument,
  evaluated: EvaluatedDocument,
  point: PatternPoint,
  boundsMap?: ReadonlyMap<Id, PieceBounds>,
): AssistElement {
  return {
    kind: AssistElementKind.Point,
    id: point.id,
    pieceId: point.pieceId,
    description: describePoint(document, evaluated, point, boundsMap),
  };
}

export function toSegmentElement(
  document: PatternDocument,
  evaluated: EvaluatedDocument,
  segment: Segment,
  boundsMap?: ReadonlyMap<Id, PieceBounds>,
): AssistElement {
  return {
    kind: AssistElementKind.Segment,
    id: segment.id,
    pieceId: segment.pieceId,
    description: describeSegment(document, evaluated, segment, boundsMap),
  };
}
