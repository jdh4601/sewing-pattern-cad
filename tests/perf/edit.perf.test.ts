import { expect, it } from 'vitest';
import fixture from '../../fixtures/edit-perf.pattern.json';
import { evaluateDocument } from '../../src/core/evaluate';
import { interpolateSpline } from '../../src/core/spline';
import type { EvaluatedDocument, PatternDocument, Vec2 } from '../../src/model/document';

function svgPath(points: Vec2[], spline: boolean): string {
  const start = points[0];
  if (!start) throw new Error('Render path is missing a starting point');
  if (!spline) return points.map(({ x, y }, index) => `${index === 0 ? 'M' : 'L'} ${x} ${y}`).join(' ');
  const result = interpolateSpline(points);
  if (!result.ok) throw new Error(result.error.message);
  const cubics = result.value.map(({ c1, c2, p3 }) => `C ${c1.x} ${c1.y} ${c2.x} ${c2.y} ${p3.x} ${p3.y}`);
  return [`M ${start.x} ${start.y}`, ...cubics].join(' ');
}

// QA's render model does the geometry and SVG path work without browser DOM or paint.
function buildRenderModel(document: PatternDocument, evaluated: EvaluatedDocument) {
  const placements = new Map(document.pieces.map(({ id, placement }) => [id, placement]));
  const points = new Map(document.points.map(({ id, pieceId }) => {
    const point = evaluated.points.get(id);
    const placement = placements.get(pieceId);
    if (!point || !placement) throw new Error(`Cannot render ${id}`);
    return [id, { x: point.x.value + placement.x, y: point.y.value + placement.y }] as const;
  }));
  const paths = document.segments.map(({ pointIds, kind }) => {
    const vertices = pointIds.map((id) => {
      const point = points.get(id);
      if (!point) throw new Error(`Cannot render path through ${id}`);
      return point;
    });
    return svgPath(vertices, kind === 'spline');
  });
  return { points, paths };
}

function percentile95(times: number[]) {
  const sorted = [...times].sort((left, right) => left - right);
  const p95 = sorted[Math.ceil(sorted.length * 0.95) - 1];
  if (p95 === undefined) throw new Error('No samples for p95');
  return p95;
}

function measureEdit(document: PatternDocument, hip: number) {
  const edited = {
    ...document,
    dimensions: document.dimensions.map((dimension) =>
      dimension.name === '엉덩이둘레' ? { ...dimension, value: hip } : dimension),
  };
  const start = performance.now();
  const evaluated = evaluateDocument(edited);
  const render = buildRenderModel(edited, evaluated);
  const duration = performance.now() - start;
  expect(evaluated.errors).toEqual([]);
  expect(render.points.size).toBe(100);
  expect(render.paths).toHaveLength(document.segments.length);
  expect(render.points.get('front-hip')?.x).toBe((hip + 80) / 4);
  return duration;
}

it('measures evaluation and SVG path preparation for 200 edits of a two-piece, 100-point drawing', () => {
  const document = structuredClone(fixture) as PatternDocument;
  expect(document.pieces).toHaveLength(2);
  expect(document.points).toHaveLength(100);
  for (let index = 0; index < 30; index++) measureEdit(document, 960 + index);
  const samples = Array.from({ length: 200 }, (_, index) => measureEdit(document, 900 + index));
  const p95 = percentile95(samples);
  expect(p95).toBeGreaterThanOrEqual(0);
  console.info(`[edit perf] n=${samples.length} p95=${p95.toFixed(3)} ms`);
});
