import { useEffect, useRef, useState } from 'react';

import type {
  EvaluatedDocument,
  Id,
  PatternDocument,
  PatternPoint,
  Piece,
  Segment,
  Vec2,
} from '../model/document';
import { SegmentRole } from '../model/document';
import type { PointDragSession } from '../ui/drag';
import { applyPointDragDelta, beginPointDrag, finishPointDrag } from '../ui/drag';
import type { Selection } from '../ui/state/types';
import type { Viewport } from '../ui/viewport';
import { computeViewBox, pickRulerSteps, screenToDoc } from '../ui/viewport';
import { LeftRuler, RULER_SIZE_PX, TopRuler } from './Rulers';

interface BoardProps {
  document: PatternDocument;
  evaluated: EvaluatedDocument;
  lastValidEvaluated: EvaluatedDocument;
  dragGhostEvaluated?: EvaluatedDocument | null;
  viewport: Viewport;
  selection: Selection;
  showGuides: boolean;
  pointerDoc: Vec2 | null;
  onSelect: (selection: Selection) => void;
  onPointerMoveDoc: (point: Vec2 | null) => void;
  onBeginDrag?: () => void;
  onPreviewDocument?: (document: PatternDocument) => void;
  onCommitDragDocument?: (document: PatternDocument) => void;
}

function getPointStateKind(point: PatternPoint): 'free' | 'formula' | 'corrected' {
  const isFormula = point.x.kind === 'formula' || point.y.kind === 'formula';
  if (!isFormula) return 'free';
  const hasOffset =
    (point.x.kind === 'formula' && Math.abs(point.x.offset) > 1e-9) ||
    (point.y.kind === 'formula' && Math.abs(point.y.offset) > 1e-9);
  return hasOffset ? 'corrected' : 'formula';
}

function PointMarker({
  point,
  pos,
  piece,
  radiusMm,
  selected,
  onSelect,
  onPointerDown,
}: {
  point: PatternPoint;
  pos: Vec2;
  piece: Piece;
  radiusMm: number;
  selected: boolean;
  onSelect: (selection: Selection) => void;
  onPointerDown: (event: React.PointerEvent<SVGGElement>, pointId: Id) => void;
}) {
  const stateKind = getPointStateKind(point);
  const absX = piece.placement.x + pos.x;
  const absY = piece.placement.y + pos.y;
  const stateLabel =
    stateKind === 'free' ? '자유점' : stateKind === 'corrected' ? '보정점' : '수식점';
  const ariaLabel = `${point.label ?? point.id} (${stateLabel}, X ${pos.x.toFixed(1)} mm, Y ${pos.y.toFixed(1)} mm)`;

  return (
    <g
      data-point-id={point.id}
      data-point-state={stateKind}
      data-doc-x={String(pos.x)}
      data-doc-y={String(pos.y)}
      className={`cad-point cad-point-${stateKind}${selected ? ' is-selected' : ''}`}
      role="button"
      tabIndex={0}
      aria-label={ariaLabel}
      onPointerDown={(event) => onPointerDown(event, point.id)}
      onClick={(event) => {
        event.stopPropagation();
        onSelect({ kind: 'point', id: point.id });
      }}
    >
      {stateKind === 'free' ? (
        <circle cx={absX} cy={absY} r={radiusMm} />
      ) : (
        <polygon
          points={`${absX},${absY - radiusMm * 1.25} ${absX + radiusMm * 1.25},${absY} ${absX},${absY + radiusMm * 1.25} ${absX - radiusMm * 1.25},${absY}`}
        />
      )}
      {stateKind === 'corrected' && (
        <circle
          cx={absX}
          cy={absY}
          r={radiusMm * 1.9}
          className="cad-point-corrected-ring"
        />
      )}
    </g>
  );
}

function renderSegment(
  segment: Segment,
  piece: Piece,
  evaluated: EvaluatedDocument,
  selected: boolean,
  onSelect: (selection: Selection) => void,
) {
  const pts: Vec2[] = [];
  for (const pointId of segment.pointIds) {
    const resolved = evaluated.points.get(pointId);
    if (!resolved) return null;
    pts.push({
      x: piece.placement.x + resolved.x.value,
      y: piece.placement.y + resolved.y.value,
    });
  }
  if (pts.length < 2) return null;

  const first = pts[0]!;
  const d =
    `M ${first.x} ${first.y} ` +
    pts
      .slice(1)
      .map((p) => `L ${p.x} ${p.y}`)
      .join(' ');

  return (
    <path
      key={segment.id}
      data-segment-id={segment.id}
      data-segment-role={segment.role}
      d={d}
      className={`cad-segment cad-segment-${segment.role}${selected ? ' is-selected' : ''}`}
      onClick={(event) => {
        event.stopPropagation();
        onSelect({ kind: 'segment', id: segment.id });
      }}
    />
  );
}

export function Board({
  document,
  evaluated,
  lastValidEvaluated,
  dragGhostEvaluated = null,
  viewport,
  selection,
  showGuides,
  pointerDoc,
  onSelect,
  onPointerMoveDoc,
  onBeginDrag,
  onPreviewDocument,
  onCommitDragDocument,
}: BoardProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const svgRef = useRef<SVGSVGElement | null>(null);
  const dragRef = useRef<PointDragSession | null>(null);
  const [size, setSize] = useState({ width: 760, height: 520 });

  useEffect(() => {
    const element = containerRef.current;
    if (!element) return;
    const updateSize = () => {
      const rect = element.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        setSize({
          width: Math.max(100, Math.floor(rect.width - RULER_SIZE_PX)),
          height: Math.max(100, Math.floor(rect.height - RULER_SIZE_PX)),
        });
      }
    };
    updateSize();
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(updateSize);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  const hasErrors = evaluated.errors.length > 0;
  const activeEval = hasErrors ? lastValidEvaluated : evaluated;
  const viewBox = computeViewBox(viewport, size.width, size.height);
  const { minorMm, majorMm } = pickRulerSteps(viewport.pxPerMm);
  const pointRadiusMm = Math.max(1.2, 4.5 / viewport.pxPerMm);
  const pieceById = new Map(document.pieces.map((p) => [p.id, p]));

  const clientToDoc = (clientX: number, clientY: number): Vec2 | null => {
    const svg = svgRef.current;
    if (!svg) return null;
    const rect = svg.getBoundingClientRect();
    return screenToDoc({ x: clientX - rect.left, y: clientY - rect.top }, viewport);
  };

  const handlePointPointerDown = (event: React.PointerEvent<SVGGElement>, pointId: Id) => {
    if (event.button !== 0) return;
    event.stopPropagation();
    const docPt = clientToDoc(event.clientX, event.clientY);
    if (!docPt) return;
    onSelect({ kind: 'point', id: pointId });
    dragRef.current = beginPointDrag(document, pointId, docPt);
    onBeginDrag?.();
  };

  const handlePointerMove = (event: React.PointerEvent<SVGSVGElement>) => {
    const docPt = clientToDoc(event.clientX, event.clientY);
    if (!docPt) return;
    onPointerMoveDoc(docPt);
    if (dragRef.current && onPreviewDocument) {
      onPreviewDocument(applyPointDragDelta(dragRef.current, docPt));
    }
  };

  const handlePointerUp = (event: React.PointerEvent<SVGSVGElement>) => {
    if (!dragRef.current) return;
    const session = dragRef.current;
    dragRef.current = null;
    const docPt = clientToDoc(event.clientX, event.clientY) ?? session.startDocPoint;
    const finalDoc = finishPointDrag(applyPointDragDelta(session, docPt));
    onCommitDragDocument?.(finalDoc);
  };

  return (
    <div ref={containerRef} className="board-shell">
      <div className="ruler-corner" aria-hidden="true">
        {document.displayUnit}
      </div>
      <TopRuler
        viewport={viewport}
        widthPx={size.width}
        unit={document.displayUnit}
        pointerDoc={pointerDoc}
      />
      <LeftRuler
        viewport={viewport}
        heightPx={size.height}
        unit={document.displayUnit}
        pointerDoc={pointerDoc}
      />
      <div className="board-canvas-wrap">
        {hasErrors && (
          <div className="board-stale-banner" role="status">
            수식 오류가 있어 마지막 정상 도형을 흐리게 표시하고 있습니다.
          </div>
        )}
        <svg
          ref={svgRef}
          className={`board-svg${hasErrors ? ' is-stale' : ''}`}
          width={size.width}
          height={size.height}
          viewBox={`${viewBox.x} ${viewBox.y} ${viewBox.width} ${viewBox.height}`}
          role="img"
          aria-label="패턴 작업 영역"
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerLeave={() => onPointerMoveDoc(null)}
          onClick={() => onSelect({ kind: 'none' })}
        >
          <defs>
            <pattern
              id="cad-grid-minor"
              width={minorMm}
              height={minorMm}
              patternUnits="userSpaceOnUse"
            >
              <path
                d={`M ${minorMm} 0 L 0 0 0 ${minorMm}`}
                fill="none"
                className="grid-minor"
                vectorEffect="non-scaling-stroke"
              />
            </pattern>
            <pattern
              id="cad-grid-major"
              width={majorMm}
              height={majorMm}
              patternUnits="userSpaceOnUse"
            >
              <rect width={majorMm} height={majorMm} fill="url(#cad-grid-minor)" />
              <path
                d={`M ${majorMm} 0 L 0 0 0 ${majorMm}`}
                fill="none"
                className="grid-major"
                vectorEffect="non-scaling-stroke"
              />
            </pattern>
          </defs>

          <rect
            x={viewBox.x}
            y={viewBox.y}
            width={viewBox.width}
            height={viewBox.height}
            fill="url(#cad-grid-major)"
          />

          <line
            x1={viewBox.x}
            y1={0}
            x2={viewBox.x + viewBox.width}
            y2={0}
            className="grid-axis"
            vectorEffect="non-scaling-stroke"
          />
          <line
            x1={0}
            y1={viewBox.y}
            x2={0}
            y2={viewBox.y + viewBox.height}
            className="grid-axis"
            vectorEffect="non-scaling-stroke"
          />

          {dragGhostEvaluated && (
            <g className="cad-ghost-layer" aria-hidden="true">
              {document.segments.map((segment) => {
                const piece = pieceById.get(segment.pieceId);
                if (!piece) return null;
                const pts = segment.pointIds
                  .map((id) => dragGhostEvaluated.points.get(id))
                  .filter((p): p is NonNullable<typeof p> => p !== undefined)
                  .map((p) => ({
                    x: piece.placement.x + p.x.value,
                    y: piece.placement.y + p.y.value,
                  }));
                if (pts.length < 2) return null;
                const first = pts[0]!;
                const d =
                  `M ${first.x} ${first.y} ` +
                  pts
                    .slice(1)
                    .map((p) => `L ${p.x} ${p.y}`)
                    .join(' ');
                return <path key={`ghost-${segment.id}`} d={d} className="cad-ghost-segment" />;
              })}
            </g>
          )}

          {document.segments
            .filter((seg) => showGuides || seg.role !== SegmentRole.Guide)
            .map((segment) => {
              const piece = pieceById.get(segment.pieceId);
              if (!piece) return null;
              return renderSegment(
                segment,
                piece,
                activeEval,
                selection.kind === 'segment' && selection.id === segment.id,
                onSelect,
              );
            })}

          {document.points.map((point) => {
            const piece = pieceById.get(point.pieceId);
            const resolved = activeEval.points.get(point.id);
            if (!piece || !resolved) return null;
            return (
              <PointMarker
                key={point.id}
                point={point}
                pos={{ x: resolved.x.value, y: resolved.y.value }}
                piece={piece}
                radiusMm={pointRadiusMm}
                selected={selection.kind === 'point' && selection.id === point.id}
                onSelect={onSelect}
                onPointerDown={handlePointPointerDown}
              />
            );
          })}
        </svg>
      </div>
    </div>
  );
}
