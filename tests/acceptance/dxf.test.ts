import { describe, expect, it } from 'vitest';
import { writeDxf } from '../../src/core/dxf';
import { interpolateSpline } from '../../src/core/spline';
import type { EvaluatedDocument, PatternDocument, ResolvedAxis, Vec2 } from '../../src/model/document';
import { createSquareDocument } from '../../src/model/samples';
import { readDxf } from '../support/dxfReader';
import { maximumSampledDeviation } from '../support/referenceSpline';

function exportDrawing(document: PatternDocument, pieceIds: string[], includeCheckLines = false) {
  const evaluated: EvaluatedDocument = { scope: new Map(), points: new Map(), errors: [] };
  function resolve(value: number): ResolvedAxis {
    return { base: value, value, offset: 0 };
  }
  const points = document.points.map(({ id, x, y }) => {
    if (x.kind !== 'free' || y.kind !== 'free') throw new Error('DXF sample requires free coordinates');
    return [id, { id, x: resolve(x.value), y: resolve(y.value) }] as const;
  });
  const result = writeDxf(document, { ...evaluated, points: new Map(points) }, { pieceIds, includeCheckLines });
  if (!result.ok) throw new Error(result.error.message);
  return readDxf(result.value);
}

function edgeDistances(polyline: readonly Vec2[]) {
  return polyline.slice(1).map((end, index) => {
    const start = polyline[index];
    if (!start) throw new Error('Missing start vertex');
    return Math.hypot(end.x - start.x, end.y - start.y);
  });
}

function addGuide(document: PatternDocument, points: readonly Vec2[]) {
  const pointIds = points.map(({ x, y }, index) => {
    const id = `guide-${index}`;
    document.points.push({ id, pieceId: 'square', x: { kind: 'free', value: x }, y: { kind: 'free', value: y } });
    return id;
  });
  document.segments.push({ id: 'guide', pieceId: 'square', kind: 'spline', role: 'guide', pointIds });
}

describe('ASCII DXF exchange', () => {
  it('declares mm, closes the outline and puts 100 mm horizontal and vertical checks on a separate layer', () => {
    const drawing = exportDrawing(createSquareDocument(), ['square'], true);
    expect(drawing.units).toBe(4);
    const outlines = drawing.paths.filter((path) => path.closed);
    expect(outlines).toHaveLength(1);
    const outline = outlines[0];
    if (!outline) throw new Error('Missing square outline');
    const checks = drawing.paths.filter((path) => !path.closed);
    expect(checks).toHaveLength(2);
    expect(new Set(checks.map(({ layer }) => layer)).size).toBe(1);
    expect(checks[0]?.layer).not.toBe(outline.layer);
    const directions = checks.map(({ vertices }) => {
      expect(vertices).toHaveLength(2);
      const [start, end] = vertices;
      if (!start || !end) throw new Error('Missing check vertices');
      const dx = Math.abs(end.x - start.x);
      const dy = Math.abs(end.y - start.y);
      expect(Math.abs(Math.hypot(dx, dy) - 100)).toBeLessThanOrEqual(0.01);
      expect(Math.min(dx, dy)).toBeLessThanOrEqual(0.01);
      return dx > dy ? 'horizontal' : 'vertical';
    });
    expect(directions.sort()).toEqual(['horizontal', 'vertical']);
  });

  it('applies translation before flipping Y and approximates an asymmetric open spline within 0.1 mm', () => {
    const document = createSquareDocument();
    const piece = document.pieces[0];
    if (!piece) throw new Error('Missing square');
    piece.placement = { x: 121, y: 73 };
    const local = [{ x: 12, y: 17 }, { x: 29, y: 68 }, { x: 82, y: 23 }, { x: 93, y: 42 }];
    addGuide(document, local);
    const drawing = exportDrawing(document, ['square']);
    const guides = drawing.paths.filter(({ closed }) => !closed);
    expect(guides).toHaveLength(1);
    const guide = guides[0];
    if (!guide) throw new Error('Missing guide');
    expect(guide.vertices[0]).toEqual({ x: 133, y: -90 });
    expect(guide.vertices.at(-1)).toEqual({ x: 214, y: -115 });
    const converted = guide.vertices.map(({ x, y }) => ({ x: x - 121, y: -y - 73 }));
    const curves = interpolateSpline(local);
    if (!curves.ok) throw new Error(curves.error.message);
    expect(maximumSampledDeviation(curves.value, converted)).toBeLessThanOrEqual(0.1);
  });

  it('exports only selected pieces, with the original spacing and 100 mm edges', () => {
    const document = createSquareDocument();
    const square = document.pieces[0];
    if (!square) throw new Error('Missing square');
    const copy = createSquareDocument();
    document.points.push(...copy.points.map((p) => ({ ...p, id: `b-${p.id}`, pieceId: 'second' })));
    document.segments.push(...copy.segments.map((s) => ({
      ...s, id: `b-${s.id}`, pieceId: 'second', pointIds: s.pointIds.map((id) => `b-${id}`),
    })));
    document.pieces.push({
      ...square, id: 'second', name: '두 번째', placement: { x: 154, y: 27 },
      outline: square.outline.map((step) => ({ ...step, segmentId: `b-${step.segmentId}` })),
    });

    const drawing = exportDrawing(document, ['square', 'second']);
    expect(drawing.paths).toHaveLength(2);
    const extents = drawing.paths.map(({ closed, vertices }) => {
      expect(closed).toBe(true);
      for (const distance of edgeDistances(vertices)) {
        if (distance !== 0) expect(Math.abs(distance - 100)).toBeLessThanOrEqual(0.01);
      }
      const xs = vertices.map(({ x }) => x);
      const ys = vertices.map(({ y }) => y);
      return [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
    });
    expect(extents.sort((a, b) => (a[0] ?? 0) - (b[0] ?? 0))).toEqual([
      [0, 100, -100, 0], [154, 254, -127, -27],
    ]);
    expect(exportDrawing(document, ['second']).paths).toHaveLength(1);
  });
});
