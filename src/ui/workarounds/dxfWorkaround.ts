import type { DxfOptions } from '../../core/dxf';
import type {
  EvaluatedDocument,
  GeometryError,
  PatternDocument,
  Piece,
  Result,
  Segment,
  Vec2,
} from '../../model/document';
import { GeometryErrorCode, SegmentKind, SegmentRole } from '../../model/document';
import { flattenCurvesWorkaround, interpolateSplineWorkaround } from './splineWorkaround';

function formatCoord(value: number): string {
  return (Math.round(value * 10000) / 10000).toFixed(4);
}

function segmentToPoints(
  segment: Segment,
  piece: Piece,
  evaluated: EvaluatedDocument,
): Result<Vec2[], GeometryError> {
  const pts: Vec2[] = [];
  for (const pointId of segment.pointIds) {
    const resolved = evaluated.points.get(pointId);
    if (!resolved) {
      return {
        ok: false,
        error: { code: GeometryErrorCode.MissingReference, message: `점 ${pointId}을 찾을 수 없습니다.` },
      };
    }
    pts.push({
      x: piece.placement.x + resolved.x.value,
      y: piece.placement.y + resolved.y.value,
    });
  }
  if (segment.kind === SegmentKind.Spline && pts.length >= 2) {
    const spline = interpolateSplineWorkaround(pts);
    if (!spline.ok) return spline;
    return { ok: true, value: flattenCurvesWorkaround(spline.value, 0.1) };
  }
  return { ok: true, value: pts };
}

function appendPolyline(lines: string[], layer: string, pts: readonly Vec2[], closed: boolean): void {
  lines.push('0', 'POLYLINE', '8', layer, '66', '1', '70', closed ? '1' : '0');
  for (const pt of pts) {
    lines.push('0', 'VERTEX', '8', layer, '10', formatCoord(pt.x), '20', formatCoord(-pt.y), '30', '0.0000');
  }
  lines.push('0', 'SEQEND', '8', layer);
}

/**
 * Fallback ASCII DXF R12 writer used only while src/core/dxf.ts throws NotImplementedError.
 */
export function writeDxfWorkaround(
  document: PatternDocument,
  evaluated: EvaluatedDocument,
  options: DxfOptions,
): Result<string, GeometryError> {
  const lines: string[] = [
    '0', 'SECTION', '2', 'HEADER',
    '9', '$INSUNITS', '70', '4',
    '9', '$MEASUREMENT', '70', '1',
    '0', 'ENDSEC',
    '0', 'SECTION', '2', 'ENTITIES',
  ];

  const selectedIds = new Set(options.pieceIds);
  const segById = new Map(document.segments.map((s) => [s.id, s]));

  for (const piece of document.pieces) {
    if (!selectedIds.has(piece.id)) continue;

    if (piece.outline.length > 0) {
      const outlinePts: Vec2[] = [];
      for (const step of piece.outline) {
        const seg = segById.get(step.segmentId);
        if (!seg) {
          return {
            ok: false,
            error: { code: GeometryErrorCode.MissingReference, message: `외곽선 ${step.segmentId}이 없습니다.` },
          };
        }
        const resolved = segmentToPoints(seg, piece, evaluated);
        if (!resolved.ok) return resolved;
        const ordered = step.reversed ? [...resolved.value].reverse() : resolved.value;
        if (outlinePts.length > 0) {
          outlinePts.push(...ordered.slice(1));
        } else {
          outlinePts.push(...ordered);
        }
      }
      if (outlinePts.length > 2) {
        const first = outlinePts[0]!;
        const last = outlinePts[outlinePts.length - 1]!;
        const closedLoop = Math.hypot(first.x - last.x, first.y - last.y) < 0.05;
        const deduped = closedLoop ? outlinePts.slice(0, -1) : outlinePts;
        appendPolyline(lines, `OUTLINE_${piece.id}`, deduped, closedLoop);
      }
    }

    for (const seg of document.segments) {
      if (seg.pieceId !== piece.id) continue;
      if (seg.role === SegmentRole.Outline) continue;
      const resolved = segmentToPoints(seg, piece, evaluated);
      if (!resolved.ok) return resolved;
      const layer = seg.role === SegmentRole.Centerline ? `CENTER_${piece.id}` : `GUIDE_${piece.id}`;
      appendPolyline(lines, layer, resolved.value, false);
    }
  }

  if (options.includeCheckLines) {
    appendPolyline(lines, 'CHECK_100MM', [{ x: 0, y: -20 }, { x: 100, y: -20 }], false);
    appendPolyline(lines, 'CHECK_100MM', [{ x: -20, y: 0 }, { x: -20, y: 100 }], false);
  }

  lines.push('0', 'ENDSEC', '0', 'EOF');
  return { ok: true, value: `${lines.join('\n')}\n` };
}
