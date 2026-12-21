import {
  SegmentRole,
  type Dimension,
  type EvaluatedDocument,
  type Id,
  type PatternDocument,
  type PatternPoint,
} from '../../model/document';
import { collectNames, parseFormula } from '../formula';
import {
  buildPieceBoundsMap,
  toPointElement,
  toSegmentElement,
  type PieceBounds,
} from './describe';
import {
  AssistElementKind,
  type AssistContext,
  type AssistElement,
  type LassoSelection,
} from './types';

const MAX_REFERENCES = 40;
const CENTER_EPS = 1e-3;

function collectExpressionNames(document: PatternDocument, expression: string): Set<string> {
  const varsByName = new Map(document.variables.map(v => [v.name, v.expression]));
  const seen = new Set<string>();
  const queue = [expression];

  while (queue.length > 0) {
    const expr = queue.pop()!;
    const parsed = parseFormula(expr);
    if (!parsed.ok) continue;
    for (const name of collectNames(parsed.value)) {
      if (seen.has(name)) continue;
      seen.add(name);
      const nextExpr = varsByName.get(name);
      if (nextExpr !== undefined) queue.push(nextExpr);
    }
  }
  return seen;
}

function relatedDimensions(document: PatternDocument, point: PatternPoint): Dimension[] {
  const names = new Set<string>();
  if (point.x.kind === 'formula') {
    for (const n of collectExpressionNames(document, point.x.expression)) names.add(n);
  }
  if (point.y.kind === 'formula') {
    for (const n of collectExpressionNames(document, point.y.expression)) names.add(n);
  }
  return document.dimensions.filter(d => names.has(d.name));
}

function pieceCenterlineX(
  document: PatternDocument,
  evaluated: EvaluatedDocument,
  pieceId: Id,
  bounds: PieceBounds | undefined,
): number | undefined {
  const piece = document.pieces.find(p => p.id === pieceId);
  const centerSeg =
    (piece?.centerlineSegmentId
      ? document.segments.find(s => s.id === piece.centerlineSegmentId)
      : undefined) ??
    document.segments.find(s => s.pieceId === pieceId && s.role === SegmentRole.Centerline);

  if (centerSeg) {
    const xs: number[] = [];
    for (const pid of centerSeg.pointIds) {
      const resolved = evaluated.points.get(pid);
      if (resolved) xs.push(resolved.x.value);
    }
    if (xs.length > 0) {
      return xs.reduce((sum, x) => sum + x, 0) / xs.length;
    }
  }

  return bounds ? (bounds.minX + bounds.maxX) / 2 : undefined;
}

/**
 * Outward direction sign along X relative to the piece centerline (PRD §7.3).
 * Emits only a direction sign (X+/X-), never coordinates or dimension values.
 */
function outwardDirectionTag(
  document: PatternDocument,
  evaluated: EvaluatedDocument,
  point: PatternPoint,
  boundsMap: ReadonlyMap<Id, PieceBounds>,
): string | undefined {
  const resolved = evaluated.points.get(point.id);
  if (!resolved) return undefined;
  const bounds = boundsMap.get(point.pieceId);
  const centerX = pieceCenterlineX(document, evaluated, point.pieceId, bounds);
  if (centerX === undefined) return undefined;

  const dx = resolved.x.value - centerX;
  if (dx > CENTER_EPS) return '바깥 = X+';
  if (dx < -CENTER_EPS) return '바깥 = X-';

  if (bounds) {
    const rightSpan = bounds.maxX - centerX;
    const leftSpan = centerX - bounds.minX;
    if (rightSpan > leftSpan + CENTER_EPS) return '중심선 위 · 바깥 = X+';
    if (leftSpan > rightSpan + CENTER_EPS) return '중심선 위 · 바깥 = X-';
  }
  return undefined;
}

function enrichTargetElement(
  document: PatternDocument,
  evaluated: EvaluatedDocument,
  element: AssistElement,
  boundsMap: ReadonlyMap<Id, PieceBounds>,
): AssistElement {
  if (element.kind !== AssistElementKind.Point) return { ...element };
  const point = document.points.find(p => p.id === element.id);
  if (!point) return { ...element };

  const extras: string[] = [];
  const outward = outwardDirectionTag(document, evaluated, point, boundsMap);
  if (outward) extras.push(outward);

  const dims = relatedDimensions(document, point);
  if (dims.length > 0) {
    // Include dimension names and ids only; never include body measurement values (PRD R17).
    extras.push(`관련 치수: ${dims.map(d => `${d.label ?? d.name}(${d.id})`).join(', ')}`);
  }

  return extras.length > 0
    ? { ...element, description: `${element.description} · ${extras.join(' · ')}` }
    : { ...element };
}

function collectReferences(
  document: PatternDocument,
  evaluated: EvaluatedDocument,
  selection: LassoSelection,
  targetIds: ReadonlySet<Id>,
  boundsMap: ReadonlyMap<Id, PieceBounds>,
): AssistElement[] {
  const refs: AssistElement[] = [];
  const seen = new Set<Id>(targetIds);
  const add = (el: AssistElement) => {
    if (seen.has(el.id) || refs.length >= MAX_REFERENCES) return;
    seen.add(el.id);
    refs.push(el);
  };

  if (selection.nearestSuggestion) add({ ...selection.nearestSuggestion });

  const targetPieces = new Set(selection.targets.map(t => t.pieceId));
  if (selection.nearestSuggestion) targetPieces.add(selection.nearestSuggestion.pieceId);

  const pointsById = new Map(document.points.map(p => [p.id, p]));
  for (const seg of document.segments) {
    if (!targetIds.has(seg.id)) continue;
    for (const pid of seg.pointIds) {
      const pt = pointsById.get(pid);
      if (pt) add(toPointElement(document, evaluated, pt, boundsMap));
    }
  }

  const samePieceFirst = <T extends { pieceId: Id }>(items: readonly T[]): T[] => [
    ...items.filter(item => targetPieces.has(item.pieceId)),
    ...items.filter(item => !targetPieces.has(item.pieceId)),
  ];

  for (const seg of samePieceFirst(document.segments)) {
    add(toSegmentElement(document, evaluated, seg, boundsMap));
  }
  for (const pt of samePieceFirst(document.points)) {
    add(toPointElement(document, evaluated, pt, boundsMap));
  }
  return refs;
}

/**
 * Task 26 & 33: describe targets (inside the circle) and nearby references (outside) for the model.
 * Adds outward X sign per candidate point; must not include dimension values (PRD R17, §7.3).
 */
export function buildAssistContext(
  document: PatternDocument,
  evaluated: EvaluatedDocument,
  selection: LassoSelection,
  request: string,
  clarifications: AssistContext['clarifications'],
): AssistContext {
  const boundsMap = buildPieceBoundsMap(document, evaluated);
  const targets = selection.targets.map(el => enrichTargetElement(document, evaluated, el, boundsMap));
  const targetIds = new Set(targets.map(t => t.id));
  const references = collectReferences(document, evaluated, selection, targetIds, boundsMap);

  return {
    request: request.trim(),
    targets,
    references,
    clarifications: clarifications.map(c => ({ question: c.question, answer: c.answer })),
  };
}

/** Human-readable preview of the context without any body dimension values. */
export function formatAssistContextPreview(context: AssistContext): string {
  const lines: string[] = [`요청: ${context.request}`];
  lines.push('수정 대상(영역 안):');
  if (context.targets.length === 0) {
    lines.push('  (없음)');
  } else {
    for (const t of context.targets) lines.push(`  - [${t.kind}] ${t.id}: ${t.description}`);
  }
  lines.push('참조 요소(영역 밖):');
  if (context.references.length === 0) {
    lines.push('  (없음)');
  } else {
    for (const r of context.references) lines.push(`  - [${r.kind}] ${r.id}: ${r.description}`);
  }
  if (context.clarifications.length > 0) {
    lines.push('이전 확인:');
    for (const c of context.clarifications) {
      lines.push(`  Q: ${c.question}`);
      lines.push(`  A: ${c.answer}`);
    }
  }
  return lines.join('\n');
}
