import type { AssistElement, LassoPath, LassoSelection } from '../core/assist/types';
import { AssistElementKind } from '../core/assist/types';
import type {
  Annotation,
  EvaluatedDocument,
  PatternDocument,
  Vec2,
} from '../model/document';
import { AnnotationStatus } from '../model/document';
import { circledNumber, lassoPathToSmoothSvgD } from '../ui/lasso';
import { Curve } from './Curve';

interface LassoOverlayProps {
  document: PatternDocument;
  evaluated: EvaluatedDocument;
  activePath: LassoPath | null;
  drawing: boolean;
  selection: LassoSelection | null;
  /** Numbered badges ①② appear only when the candidate chip is expanded or during clarification. */
  showNumbers?: boolean;
  previewDocument?: PatternDocument | null;
  previewEvaluated?: EvaluatedDocument | null;
  annotations?: readonly Annotation[];
  radiusMm: number;
  onPickCandidate?: (element: AssistElement) => void;
  onSelectAnnotation?: (annotation: Annotation) => void;
}

function candidatePosition(
  element: AssistElement,
  document: PatternDocument,
  evaluated: EvaluatedDocument,
): Vec2 | null {
  const piece = document.pieces.find((p) => p.id === element.pieceId);
  if (!piece) return null;

  if (element.kind === AssistElementKind.Point) {
    const resolved = evaluated.points.get(element.id);
    if (!resolved) return null;
    return {
      x: piece.placement.x + resolved.x.value,
      y: piece.placement.y + resolved.y.value,
    };
  }

  const seg = document.segments.find((s) => s.id === element.id);
  if (!seg || seg.pointIds.length < 2) return null;
  const pts = seg.pointIds
    .map((id) => evaluated.points.get(id))
    .filter((r): r is NonNullable<typeof r> => r !== undefined);
  if (pts.length < 2) return null;
  const mid = pts[Math.floor(pts.length / 2)]!;
  return {
    x: piece.placement.x + mid.x.value,
    y: piece.placement.y + mid.y.value,
  };
}

export function LassoOverlay({
  document,
  evaluated,
  activePath,
  drawing,
  selection,
  showNumbers = false,
  previewDocument = null,
  previewEvaluated = null,
  annotations = [],
  radiusMm,
  onPickCandidate,
  onSelectAnnotation,
}: LassoOverlayProps) {
  const pieceById = new Map(document.pieces.map((p) => [p.id, p]));
  const openAnnotations = annotations.filter((note) => note.status === AnnotationStatus.Open);
  const displayTargets = selection
    ? selection.targets.length > 0
      ? selection.targets
      : selection.nearestSuggestion
        ? [selection.nearestSuggestion]
        : []
    : [];

  return (
    <g className="cad-lasso-layer">
      {openAnnotations.map((note) => {
        const d = lassoPathToSmoothSvgD(note.path, true);
        if (!d) return null;
        const first = note.path[0]!;
        return (
          <g
            key={`note-${note.id}`}
            data-annotation-id={note.id}
            className="cad-annotation-circle"
            role="button"
            tabIndex={0}
            aria-label={`열린 메모: ${note.text}`}
            onClick={(event) => {
              event.stopPropagation();
              onSelectAnnotation?.(note);
            }}
          >
            <path d={d} className="cad-annotation-path" />
            <text x={first.x} y={first.y - radiusMm} className="cad-annotation-tag">
              메모
            </text>
          </g>
        );
      })}

      {previewDocument && previewEvaluated && (
        <g className="cad-assist-preview-layer" data-testid="assist-preview-outline" aria-hidden="true">
          {previewDocument.segments.map((segment) => {
            const piece = previewDocument.pieces.find((p) => p.id === segment.pieceId);
            if (!piece) return null;
            return (
              <Curve
                key={`assist-preview-${segment.id}`}
                segment={segment}
                piece={piece}
                evaluated={previewEvaluated}
                selected={false}
                ghost
              />
            );
          })}
        </g>
      )}

      {activePath && activePath.length >= 2 && (
        <path
          data-testid="lasso-path"
          d={lassoPathToSmoothSvgD(activePath, !drawing)}
          className={`cad-lasso-path${drawing ? ' is-drawing' : ' is-closed'}`}
        />
      )}

      {displayTargets.map((target, index) => {
        const pos = candidatePosition(target, document, evaluated);
        if (!pos) return null;
        const badgeLabel = circledNumber(index);
        const seg =
          target.kind === AssistElementKind.Segment
            ? document.segments.find((s) => s.id === target.id)
            : undefined;
        const piece = pieceById.get(target.pieceId);

        return (
          <g
            key={`cand-${target.kind}-${target.id}`}
            data-candidate-id={target.id}
            data-candidate-index={String(index + 1)}
            className="cad-lasso-candidate"
          >
            {seg && piece && (
              <g className="cad-lasso-segment-halo" aria-hidden="true">
                <Curve segment={seg} piece={piece} evaluated={evaluated} selected={false} />
              </g>
            )}
            {target.kind === AssistElementKind.Point && (
              <circle
                cx={pos.x}
                cy={pos.y}
                r={radiusMm * 2.2}
                className="cad-lasso-point-halo"
                aria-hidden="true"
              />
            )}
            {showNumbers && (
              <g
                className="cad-lasso-badge"
                transform={`translate(${pos.x + radiusMm * 2.1}, ${pos.y - radiusMm * 1.9})`}
                role="button"
                tabIndex={0}
                aria-label={`후보 ${index + 1}: ${target.description}`}
                onPointerDown={(event) => event.stopPropagation()}
                onClick={(event) => {
                  event.stopPropagation();
                  onPickCandidate?.(target);
                }}
              >
                <circle cx={0} cy={0} r={radiusMm * 1.9} className="cad-lasso-badge-bg" />
                <text
                  x={0}
                  y={radiusMm * 0.65}
                  textAnchor="middle"
                  fontSize={radiusMm * 2.3}
                  className="cad-lasso-badge-text"
                >
                  {badgeLabel}
                </text>
              </g>
            )}
          </g>
        );
      })}
    </g>
  );
}
