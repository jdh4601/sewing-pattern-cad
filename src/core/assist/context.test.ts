import { readFileSync } from 'node:fs';

import { describe, expect, it } from 'vitest';

import type { PatternDocument, Vec2 } from '../../model/document';
import { evaluateDocument } from '../evaluate';
import { parseDocument } from '../import';
import { buildAssistContext, formatAssistContextPreview } from './context';
import { selectInLasso } from './lasso';

function circlePath(cx: number, cy: number, radius: number, steps = 24): Vec2[] {
  const path: Vec2[] = [];
  for (let i = 0; i < steps; i++) {
    const angle = (2 * Math.PI * i) / steps;
    path.push({ x: cx + Math.cos(angle) * radius, y: cy + Math.sin(angle) * radius });
  }
  return path;
}

function loadSkirtWithSecretNumbers(): PatternDocument {
  const text = new TextDecoder().decode(readFileSync('fixtures/skirt.pattern.json'));
  const loaded = parseDocument(text);
  if (!loaded.ok) throw new Error(loaded.error.message);
  const doc = loaded.value;
  // Use distinctive body dimension values to ensure none ever leak into context.
  doc.dimensions = doc.dimensions.map((d, index) => ({
    ...d,
    value: [973.25, 84.75, 191.5, 617.25][index] ?? d.value,
  }));
  return doc;
}

describe('buildAssistContext', () => {
  it('separates targets inside the circle from references outside with no overlap', () => {
    const doc = loadSkirtWithSecretNumbers();
    const evaluated = evaluateDocument(doc);
    // Circle around front hip point
    const frontPiece = doc.pieces[0]!;
    const frontHip = doc.points.find(p => p.pieceId === frontPiece.id && p.x.kind === 'formula')!;
    const resolved = evaluated.points.get(frontHip.id)!;
    const selection = selectInLasso(
      doc,
      evaluated,
      circlePath(resolved.x.value + frontPiece.placement.x, resolved.y.value + frontPiece.placement.y, 15),
    );

    const ctx = buildAssistContext(doc, evaluated, selection, '  여기 5 mm 바깥으로  ', []);

    expect(ctx.request).toBe('여기 5 mm 바깥으로');
    expect(ctx.targets.length).toBeGreaterThan(0);
    expect(ctx.references.length).toBeGreaterThan(0);

    const targetIds = new Set(ctx.targets.map(t => t.id));
    for (const ref of ctx.references) {
      expect(targetIds.has(ref.id)).toBe(false);
    }
  });

  it('never includes any body dimension values anywhere in the serialized context (PRD R17)', () => {
    const doc = loadSkirtWithSecretNumbers();
    const evaluated = evaluateDocument(doc);
    const frontPiece = doc.pieces[0]!;
    const frontHip = doc.points.find(p => p.pieceId === frontPiece.id && p.x.kind === 'formula')!;
    const resolved = evaluated.points.get(frontHip.id)!;
    const selection = selectInLasso(
      doc,
      evaluated,
      circlePath(resolved.x.value + frontPiece.placement.x, resolved.y.value + frontPiece.placement.y, 20),
    );

    const ctx = buildAssistContext(doc, evaluated, selection, '엉덩이둘레 키워줘', []);
    const serialized = JSON.stringify(ctx);

    for (const dim of doc.dimensions) {
      expect(serialized).not.toContain(String(dim.value));
    }
    // Also verify evaluated derived values (e.g. (973.25 + 84.75)/4 = 264.5) are not leaked.
    expect(serialized).not.toContain('264.5');
    // Dimension names/ids may be listed without values so set_dimension can reference them.
    expect(serialized).toContain(doc.dimensions[0]!.name);
  });

  it('places nearestSuggestion first in references when lasso selection is empty', () => {
    const doc = loadSkirtWithSecretNumbers();
    const evaluated = evaluateDocument(doc);
    const selection = selectInLasso(doc, evaluated, circlePath(-100, 100, 10));

    expect(selection.targets).toEqual([]);
    expect(selection.nearestSuggestion).toBeDefined();

    const ctx = buildAssistContext(doc, evaluated, selection, '이 선 조정해줘', []);
    expect(ctx.targets).toEqual([]);
    expect(ctx.references[0]?.id).toBe(selection.nearestSuggestion!.id);
  });

  it('preserves prior clarification turns immutably', () => {
    const doc = loadSkirtWithSecretNumbers();
    const evaluated = evaluateDocument(doc);
    const selection = selectInLasso(doc, evaluated, circlePath(0, 0, 20));
    const clarifications = [{ question: '어느 점을 옮길까요?', answer: '앞판 엉덩이 옆점' }];

    const ctx = buildAssistContext(doc, evaluated, selection, '5 mm 바깥으로', clarifications);
    clarifications.push({ question: 'mutated', answer: 'mutated' });

    expect(ctx.clarifications).toEqual([{ question: '어느 점을 옮길까요?', answer: '앞판 엉덩이 옆점' }]);

    const previewText = formatAssistContextPreview(ctx);
    expect(previewText).toContain('요청: 5 mm 바깥으로');
    expect(previewText).toContain('어느 점을 옮길까요?');
    for (const dim of doc.dimensions) {
      expect(previewText).not.toContain(String(dim.value));
    }
  });

  it('annotates each candidate point with its outward X direction sign relative to piece centerline without leaking values', () => {
    const doc = loadSkirtWithSecretNumbers();
    const evaluated = evaluateDocument(doc);
    const frontPiece = doc.pieces[0]!;
    const frontHip = doc.points.find(p => p.pieceId === frontPiece.id && p.x.kind === 'formula')!;
    const resolved = evaluated.points.get(frontHip.id)!;
    const selection = selectInLasso(
      doc,
      evaluated,
      circlePath(resolved.x.value + frontPiece.placement.x, resolved.y.value + frontPiece.placement.y, 15),
    );

    const ctx = buildAssistContext(doc, evaluated, selection, '여기 5 mm 바깥으로', []);
    const hipTarget = ctx.targets.find(t => t.id === frontHip.id);
    expect(hipTarget?.description).toContain('바깥 = X+');

    // Mirror a piece across X so side point lies to the left of centerline -> outward must be X-.
    const mirrored = structuredClone(doc);
    const centerX = 300;
    for (const pt of mirrored.points) {
      if (pt.pieceId !== frontPiece.id) continue;
      if (pt.x.kind === 'free') pt.x = { kind: 'free', value: centerX - pt.x.value };
      else pt.x = { ...pt.x, expression: `${centerX} - (${pt.x.expression})` };
    }
    const mirroredEval = evaluateDocument(mirrored);
    const mirroredHip = mirroredEval.points.get(frontHip.id)!;
    const mirroredSelection = selectInLasso(
      mirrored,
      mirroredEval,
      circlePath(mirroredHip.x.value + frontPiece.placement.x, mirroredHip.y.value + frontPiece.placement.y, 15),
    );
    const mirroredCtx = buildAssistContext(mirrored, mirroredEval, mirroredSelection, '5 mm 바깥으로', []);
    const mirroredTarget = mirroredCtx.targets.find(t => t.id === frontHip.id);
    expect(mirroredTarget?.description).toContain('바깥 = X-');

    const serialized = JSON.stringify(mirroredCtx);
    for (const dim of mirrored.dimensions) {
      expect(serialized).not.toContain(String(dim.value));
    }
  });
});
