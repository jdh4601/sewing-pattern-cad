import { readFileSync } from 'node:fs';

import { describe, expect, it } from 'vitest';

import type { PatternDocument, Vec2 } from '../../model/document';
import { createSquareDocument } from '../../model/samples';
import { evaluateDocument } from '../evaluate';
import { parseDocument } from '../import';
import { selectInLasso } from './lasso';
import { AssistElementKind } from './types';

function circlePath(cx: number, cy: number, radius: number, steps = 24): Vec2[] {
  const path: Vec2[] = [];
  for (let i = 0; i < steps; i++) {
    const angle = (2 * Math.PI * i) / steps;
    path.push({ x: cx + Math.cos(angle) * radius, y: cy + Math.sin(angle) * radius });
  }
  return path;
}

function loadSkirtFixture(): PatternDocument {
  const text = new TextDecoder().decode(readFileSync('fixtures/skirt.pattern.json'));
  const loaded = parseDocument(text);
  if (!loaded.ok) throw new Error(loaded.error.message);
  return loaded.value;
}

describe('selectInLasso', () => {
  it('selects points and connected segments inside a circle in sheet mm', () => {
    const doc = createSquareDocument();
    const evaluated = evaluateDocument(doc);

    // Corner p2 is at (100, 0); circle of radius 15 around (100, 0) encloses p2 and touches s1 (p1-p2) and s2 (p2-p3).
    const selection = selectInLasso(doc, evaluated, circlePath(100, 0, 15));

    const pointTargets = selection.targets.filter(t => t.kind === AssistElementKind.Point);
    const segTargets = selection.targets.filter(t => t.kind === AssistElementKind.Segment);

    expect(pointTargets.map(t => t.id)).toEqual(['p2']);
    expect(segTargets.map(t => t.id)).toEqual(['s1', 's2']);
    expect(selection.nearestSuggestion).toBeUndefined();
  });

  it('detects a straight line passing through the circle even when both endpoints are outside', () => {
    const doc = createSquareDocument();
    const evaluated = evaluateDocument(doc);

    // Top edge s1 runs from (0,0) to (100,0); circle at (50, 0) radius 10 encloses no points, only s1.
    const selection = selectInLasso(doc, evaluated, circlePath(50, 0, 10));

    expect(selection.targets.map(t => ({ kind: t.kind, id: t.id }))).toEqual([
      { kind: AssistElementKind.Segment, id: 's1' },
    ]);
    expect(selection.nearestSuggestion).toBeUndefined();
  });

  it('detects spline curves passing through the circle and respects piece placement', () => {
    const doc = loadSkirtFixture();
    const evaluated = evaluateDocument(doc);

    // Back piece is placed at x = 340, y = 0.
    // Find back piece points in sheet coordinates.
    const backPiece = doc.pieces.find(p => p.placement.x > 0);
    expect(backPiece).toBeDefined();
    const backPoints = doc.points.filter(p => p.pieceId === backPiece!.id);
    const targetPoint = backPoints.find(p => {
      const resolved = evaluated.points.get(p.id);
      return resolved !== undefined && resolved.x.value > 200 && resolved.y.value > 100 && resolved.y.value < 500;
    });
    expect(targetPoint).toBeDefined();
    const resolved = evaluated.points.get(targetPoint!.id)!;
    const sheetX = resolved.x.value + backPiece!.placement.x;
    const sheetY = resolved.y.value + backPiece!.placement.y;

    const selection = selectInLasso(doc, evaluated, circlePath(sheetX, sheetY, 15));
    expect(selection.targets.some(t => t.kind === AssistElementKind.Point && t.id === targetPoint!.id)).toBe(true);
    expect(selection.targets.every(t => t.pieceId === backPiece!.id)).toBe(true);
  });

  it('is completely independent of zoom (same sheet-mm path always yields identical selection)', () => {
    const doc = loadSkirtFixture();
    const evaluated = evaluateDocument(doc);
    const path = circlePath(260, 180, 20);

    const first = selectInLasso(doc, evaluated, path);
    // Simulate re-sampling the same circle at a different zoom-derived point density.
    const denser = circlePath(260, 180, 20, 64);
    const second = selectInLasso(doc, evaluated, denser);

    expect(second.targets.map(t => t.id)).toEqual(first.targets.map(t => t.id));
  });

  it('suggests the nearest segment when nothing falls inside the circle', () => {
    const doc = createSquareDocument();
    const evaluated = evaluateDocument(doc);

    // Right edge s2 is x = 100, y in [0, 100]. Circle centered at (130, 50) radius 10 is empty.
    const selection = selectInLasso(doc, evaluated, circlePath(130, 50, 10));

    expect(selection.targets).toEqual([]);
    expect(selection.nearestSuggestion).toBeDefined();
    expect(selection.nearestSuggestion?.kind).toBe(AssistElementKind.Segment);
    expect(selection.nearestSuggestion?.id).toBe('s2');
  });

  it('handles degenerate paths without crashing', () => {
    const doc = createSquareDocument();
    const evaluated = evaluateDocument(doc);

    const empty = selectInLasso(doc, evaluated, []);
    expect(empty.targets).toEqual([]);
    expect(empty.nearestSuggestion).toBeUndefined();

    const single = selectInLasso(doc, evaluated, [{ x: 50, y: -20 }]);
    expect(single.targets).toEqual([]);
    expect(single.nearestSuggestion?.id).toBe('s1');
  });

  it('describes unnamed points using piece name and relative position, without leaking dimension values', () => {
    const doc = createSquareDocument();
    doc.dimensions.push({ id: 'd1', name: '엉덩이둘레', value: 987.5 });
    const evaluated = evaluateDocument(doc);

    // p2 is at (100, 0) in a 0..100 x 0..100 square -> top-right ("오른쪽 위")
    const selection = selectInLasso(doc, evaluated, circlePath(100, 0, 10));
    const p2 = selection.targets.find(t => t.id === 'p2');
    expect(p2).toBeDefined();
    expect(p2!.description).toContain('사각형');
    expect(p2!.description).toContain('오른쪽');
    expect(p2!.description).toContain('위');
    expect(p2!.description).not.toContain('987.5');
  });
});
