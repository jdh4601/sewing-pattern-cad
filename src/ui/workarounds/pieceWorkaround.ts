import type {
  DisplayUnit,
  DocumentError,
  EvaluatedDocument,
  Id,
  PatternDocument,
  Segment,
  Vec2,
} from '../../model/document';
import { GeometryErrorCode, SegmentKind } from '../../model/document';
import {
  curveLengthWorkaround,
  flattenCurvesWorkaround,
  interpolateSplineWorkaround,
} from './splineWorkaround';

function dist(a: Vec2, b: Vec2): number {
  return Math.hypot(b.x - a.x, b.y - a.y);
}

function segmentIntersection(a1: Vec2, a2: Vec2, b1: Vec2, b2: Vec2): Vec2 | null {
  const r = { x: a2.x - a1.x, y: a2.y - a1.y };
  const s = { x: b2.x - b1.x, y: b2.y - b1.y };
  const denom = r.x * s.y - r.y * s.x;
  if (Math.abs(denom) < 1e-9) return null;
  const qp = { x: b1.x - a1.x, y: b1.y - a1.y };
  const t = (qp.x * s.y - qp.y * s.x) / denom;
  const u = (qp.x * r.y - qp.y * r.x) / denom;
  if (t > 1e-6 && t < 1 - 1e-6 && u > 1e-6 && u < 1 - 1e-6) {
    return { x: a1.x + t * r.x, y: a1.y + t * r.y };
  }
  return null;
}

function resolveSegmentLocalPoints(segment: Segment, evaluated: EvaluatedDocument): Vec2[] | null {
  const pts: Vec2[] = [];
  for (const id of segment.pointIds) {
    const resolved = evaluated.points.get(id);
    if (!resolved) return null;
    pts.push({ x: resolved.x.value, y: resolved.y.value });
  }
  if (pts.length < 2) return null;
  if (segment.kind === SegmentKind.Spline) {
    const res = interpolateSplineWorkaround(pts);
    if (!res.ok) return pts;
    return flattenCurvesWorkaround(res.value, 0.5);
  }
  return pts;
}

export function validateDocumentPiecesWorkaround(
  document: PatternDocument,
  evaluated: EvaluatedDocument,
): DocumentError[] {
  const errors: DocumentError[] = [];
  const segById = new Map(document.segments.map((s) => [s.id, s]));

  for (const piece of document.pieces) {
    if (piece.outline.length === 0) continue;

    const chains: Vec2[][] = [];
    let missing = false;
    for (const step of piece.outline) {
      const seg = segById.get(step.segmentId);
      if (!seg) {
        errors.push({
          field: { kind: 'piece', id: piece.id },
          error: { code: GeometryErrorCode.MissingReference, message: `외곽선 ${step.segmentId}이 없습니다.` },
        });
        missing = true;
        break;
      }
      const pts = resolveSegmentLocalPoints(seg, evaluated);
      if (!pts) {
        missing = true;
        break;
      }
      chains.push(step.reversed ? [...pts].reverse() : pts);
    }
    if (missing || chains.length === 0) continue;

    // Check continuity between consecutive outline steps and wrap-around closure
    let openAt: Vec2 | null = null;
    for (let i = 0; i < chains.length; i += 1) {
      const curr = chains[i]!;
      const next = chains[(i + 1) % chains.length]!;
      const currEnd = curr[curr.length - 1]!;
      const nextStart = next[0]!;
      if (dist(currEnd, nextStart) > 0.05) {
        openAt = { x: (currEnd.x + nextStart.x) / 2, y: (currEnd.y + nextStart.y) / 2 };
        break;
      }
    }
    if (openAt) {
      errors.push({
        field: { kind: 'piece', id: piece.id },
        error: {
          code: GeometryErrorCode.OpenOutline,
          message: `${piece.name} 외곽선이 닫혀 있지 않습니다.`,
          at: openAt,
        },
      });
    }

    // Check self-intersection across flattened edges of the outline
    const edges: Array<[Vec2, Vec2]> = [];
    for (const chain of chains) {
      for (let i = 0; i < chain.length - 1; i += 1) {
        edges.push([chain[i]!, chain[i + 1]!]);
      }
    }
    let foundCross: Vec2 | null = null;
    for (let i = 0; i < edges.length && !foundCross; i += 1) {
      for (let j = i + 2; j < edges.length; j += 1) {
        if (i === 0 && j === edges.length - 1) continue;
        const hit = segmentIntersection(edges[i]![0], edges[i]![1], edges[j]![0], edges[j]![1]);
        if (hit) {
          foundCross = hit;
          break;
        }
      }
    }
    if (foundCross) {
      errors.push({
        field: { kind: 'piece', id: piece.id },
        error: {
          code: GeometryErrorCode.SelfIntersection,
          message: `${piece.name} 외곽선이 스스로 교차합니다.`,
          at: foundCross,
        },
      });
    }
  }

  return errors;
}

let dupNonce = 1;
export function duplicateDocumentWorkaround(document: PatternDocument): PatternDocument {
  dupNonce += 1;
  const tag = `copy${dupNonce}`;
  const pieceMap = new Map<Id, Id>();
  const pointMap = new Map<Id, Id>();
  const segMap = new Map<Id, Id>();

  for (const p of document.pieces) pieceMap.set(p.id, `${p.id}-${tag}`);
  for (const pt of document.points) pointMap.set(pt.id, `${pt.id}-${tag}`);
  for (const s of document.segments) segMap.set(s.id, `${s.id}-${tag}`);

  return {
    ...document,
    meta: {
      ...document.meta,
      title: document.meta.title.endsWith('(복사본)')
        ? document.meta.title
        : `${document.meta.title} (복사본)`,
    },
    dimensions: document.dimensions.map((d) => ({ ...d, id: `${d.id}-${tag}` })),
    variables: document.variables.map((v) => ({ ...v, id: `${v.id}-${tag}` })),
    points: document.points.map((pt) => ({
      ...pt,
      id: pointMap.get(pt.id) ?? `${pt.id}-${tag}`,
      pieceId: pieceMap.get(pt.pieceId) ?? pt.pieceId,
      x: { ...pt.x },
      y: { ...pt.y },
    })),
    segments: document.segments.map((s) => ({
      ...s,
      id: segMap.get(s.id) ?? `${s.id}-${tag}`,
      pieceId: pieceMap.get(s.pieceId) ?? s.pieceId,
      pointIds: s.pointIds.map((id) => pointMap.get(id) ?? id),
    })),
    pieces: document.pieces.map((p) => ({
      ...p,
      id: pieceMap.get(p.id) ?? `${p.id}-${tag}`,
      placement: { ...p.placement },
      outline: p.outline.map((step) => ({
        segmentId: segMap.get(step.segmentId) ?? step.segmentId,
        reversed: step.reversed,
      })),
      centerlineSegmentId: p.centerlineSegmentId
        ? segMap.get(p.centerlineSegmentId) ?? p.centerlineSegmentId
        : undefined,
    })),
  };
}

export interface SegmentComparison {
  segmentA: Id;
  segmentB: Id;
  lengthAMm: number;
  lengthBMm: number;
  diff: number;
}

function measureLengthMm(segment: Segment, evaluated: EvaluatedDocument): number | null {
  const pts: Vec2[] = [];
  for (const id of segment.pointIds) {
    const resolved = evaluated.points.get(id);
    if (!resolved) return null;
    pts.push({ x: resolved.x.value, y: resolved.y.value });
  }
  if (pts.length < 2) return null;
  if (segment.kind === SegmentKind.Line) {
    return dist(pts[0]!, pts[1]!);
  }
  const spline = interpolateSplineWorkaround(pts);
  if (!spline.ok) return null;
  return curveLengthWorkaround(spline.value);
}

export function compareSegmentsWorkaround(
  document: PatternDocument,
  evaluated: EvaluatedDocument,
  segAId: Id,
  segBId: Id,
): SegmentComparison | null {
  const segA = document.segments.find((s) => s.id === segAId);
  const segB = document.segments.find((s) => s.id === segBId);
  if (!segA || !segB) return null;
  const lengthAMm = measureLengthMm(segA, evaluated);
  const lengthBMm = measureLengthMm(segB, evaluated);
  if (lengthAMm === null || lengthBMm === null) return null;
  return {
    segmentA: segAId,
    segmentB: segBId,
    lengthAMm,
    lengthBMm,
    diff: lengthAMm - lengthBMm,
  };
}

export function formatDisplayLength(mm: number, unit: DisplayUnit): string {
  const value = unit === 'cm' ? mm / 10 : mm;
  const rounded = Math.round(value * 100) / 100;
  return `${rounded} ${unit}`;
}
