import type { CubicBezier, EvaluatedDocument, Piece, Segment, Vec2 } from '../model/document';
import { SegmentKind } from '../model/document';
import { interpolateSplineDoc } from '../ui/coreAdapter';
import type { Selection } from '../ui/state/types';

interface CurveProps {
  segment: Segment;
  piece: Piece;
  evaluated: EvaluatedDocument;
  selected: boolean;
  ghost?: boolean;
  onSelect?: (selection: Selection) => void;
}

function beziersToPath(curves: readonly CubicBezier[], offset: Vec2): string {
  if (curves.length === 0) return '';
  const first = curves[0]!.p0;
  const parts = [`M ${offset.x + first.x} ${offset.y + first.y}`];
  for (const c of curves) {
    parts.push(
      `C ${offset.x + c.c1.x} ${offset.y + c.c1.y}, ${offset.x + c.c2.x} ${offset.y + c.c2.y}, ${offset.x + c.p3.x} ${offset.y + c.p3.y}`,
    );
  }
  return parts.join(' ');
}

function polylineToPath(points: readonly Vec2[], offset: Vec2): string {
  if (points.length === 0) return '';
  const first = points[0]!;
  return (
    `M ${offset.x + first.x} ${offset.y + first.y} ` +
    points
      .slice(1)
      .map((p) => `L ${offset.x + p.x} ${offset.y + p.y}`)
      .join(' ')
  );
}

export function Curve({
  segment,
  piece,
  evaluated,
  selected,
  ghost = false,
  onSelect,
}: CurveProps) {
  const localPts: Vec2[] = [];
  for (const id of segment.pointIds) {
    const resolved = evaluated.points.get(id);
    if (!resolved) return null;
    localPts.push({ x: resolved.x.value, y: resolved.y.value });
  }
  if (localPts.length < 2) return null;

  let pathData: string;
  let duplicateAt: Vec2 | null = null;
  let errorCode: string | null = null;

  if (segment.kind === SegmentKind.Spline) {
    const result = interpolateSplineDoc(localPts);
    if (result.ok) {
      pathData = beziersToPath(result.value, piece.placement);
    } else {
      pathData = polylineToPath(localPts, piece.placement);
      duplicateAt = result.error.at ?? localPts[0] ?? null;
      errorCode = result.error.code;
    }
  } else {
    pathData = polylineToPath(localPts, piece.placement);
  }

  if (ghost) {
    return <path d={pathData} className="cad-ghost-segment" />;
  }

  const roleLabel =
    segment.role === 'centerline' ? '중심선' : segment.role === 'guide' ? '보조선' : '외곽선';
  const kindLabel = segment.kind === SegmentKind.Spline ? '곡선' : '직선';

  return (
    <g>
      <path
        data-segment-id={segment.id}
        data-segment-kind={segment.kind}
        data-segment-role={segment.role}
        d={pathData}
        className={`cad-segment cad-segment-${segment.role}${selected ? ' is-selected' : ''}${errorCode ? ' has-error' : ''}`}
        role="button"
        tabIndex={0}
        aria-label={`${piece.name} ${roleLabel} ${kindLabel} (${segment.id})`}
        onClick={(event) => {
          event.stopPropagation();
          onSelect?.({ kind: 'segment', id: segment.id });
        }}
      />
      {duplicateAt && errorCode && (
        <g
          data-error-code={errorCode}
          className="cad-error-marker"
          transform={`translate(${piece.placement.x + duplicateAt.x}, ${piece.placement.y + duplicateAt.y})`}
          aria-label="연속 중복점 오류 위치"
        >
          <circle cx={0} cy={0} r={4.5} className="cad-error-ring" />
          <text x={6} y={-4} className="cad-error-label">
            ! 중복점
          </text>
        </g>
      )}
    </g>
  );
}
