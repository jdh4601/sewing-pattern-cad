import { useEffect, useRef, useState } from 'react';

import type {
  Annotation,
  DocumentError,
  EvaluatedDocument,
  Id,
  PatternDocument,
  PatternPoint,
  Piece,
  Vec2,
} from '../model/document';
import { SegmentRole } from '../model/document';
import type { AssistElement, AssistPreview, LassoPath, LassoSelection, SnapTarget } from '../ui/coreAdapter';
import { findSnapTargetDoc, selectInLassoDoc } from '../ui/coreAdapter';
import type { PointDragSession } from '../ui/drag';
import { applyPointDragDelta, beginPointDrag, finishPointDrag } from '../ui/drag';
import type { MousePanSession } from '../ui/gestures';
import { beginMousePan, updateMousePan, viewportFromWheelEvent } from '../ui/gestures';
import { appendLassoPoint, beginLasso } from '../ui/lasso';
import type { ActiveLassoState, ConnectMode, Selection, SnapSettings } from '../ui/state/types';
import { ToolKind } from '../ui/state/types';
import type { Viewport } from '../ui/viewport';
import {
  computeDocumentBounds,
  computeViewBox,
  fitBoundsInViewport,
  pickRulerSteps,
  screenToDoc,
  zoomViewportCentered,
} from '../ui/viewport';
import { Curve } from './Curve';
import { LassoOverlay } from './LassoOverlay';
import { LeftRuler, RULER_SIZE_PX, TopRuler } from './Rulers';

interface BoardProps {
  document: PatternDocument;
  evaluated: EvaluatedDocument;
  lastValidEvaluated: EvaluatedDocument;
  dragGhostEvaluated?: EvaluatedDocument | null;
  pieceErrors?: readonly DocumentError[];
  lastModifiedPieceId?: Id | null;
  compareSegments?: readonly [Id | null, Id | null];
  viewport: Viewport;
  fitRequestId?: number;
  selection: Selection;
  tool?: ToolKind;
  snapSettings?: SnapSettings;
  connectMode?: ConnectMode;
  activeSnap?: SnapTarget | null;
  draftPointIds?: readonly Id[];
  activeLasso?: ActiveLassoState | null;
  showLassoNumbers?: boolean;
  assistPreview?: AssistPreview | null;
  assistPreviewEvaluated?: EvaluatedDocument | null;
  showGuides: boolean;
  pointerDoc: Vec2 | null;
  onSelect: (selection: Selection) => void;
  onPickCompareSegment?: (segmentId: Id) => void;
  onPointerMoveDoc: (point: Vec2 | null) => void;
  onActiveSnapChange?: (snap: SnapTarget | null) => void;
  onDraftAddPoint?: (docPoint: Vec2, existingPointId?: Id) => void;
  onCompleteLasso?: (path: LassoPath, selection: LassoSelection) => void;
  onPickLassoCandidate?: (element: AssistElement) => void;
  onSelectAnnotation?: (annotation: Annotation) => void;
  onViewportChange?: (viewport: Viewport) => void;
  onBeginDrag?: () => void;
  onPreviewDocument?: (document: PatternDocument) => void;
  onCommitDragDocument?: (document: PatternDocument) => void;
  bubbleOverlay?: React.ReactNode;
  renderBubbleOverlay?: (boardSize: { width: number; height: number }) => React.ReactNode;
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

export function Board({
  document,
  evaluated,
  lastValidEvaluated,
  dragGhostEvaluated = null,
  pieceErrors = [],
  lastModifiedPieceId = null,
  compareSegments = [null, null],
  viewport,
  fitRequestId = 0,
  selection,
  tool = ToolKind.Select,
  snapSettings = { endpoint: true, midpoint: true, grid: true, gridStepMm: 10 },
  connectMode = 'connect',
  activeSnap = null,
  draftPointIds = [],
  activeLasso = null,
  showLassoNumbers = false,
  assistPreview = null,
  assistPreviewEvaluated = null,
  showGuides,
  pointerDoc,
  onSelect,
  onPickCompareSegment,
  onPointerMoveDoc,
  onActiveSnapChange,
  onDraftAddPoint,
  onCompleteLasso,
  onPickLassoCandidate,
  onSelectAnnotation,
  onViewportChange,
  onBeginDrag,
  onPreviewDocument,
  onCommitDragDocument,
  bubbleOverlay = null,
  renderBubbleOverlay,
}: BoardProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const svgRef = useRef<SVGSVGElement | null>(null);
  const dragRef = useRef<PointDragSession | null>(null);
  const panRef = useRef<MousePanSession | null>(null);
  const lassoDraftRef = useRef<Vec2[] | null>(null);
  const [drawingLassoPath, setDrawingLassoPath] = useState<Vec2[] | null>(null);
  const viewportRef = useRef<Viewport>(viewport);
  const lastFittedRef = useRef<{ requestId: number; width: number; height: number } | null>(null);
  const [size, setSize] = useState({ width: 760, height: 520 });

  useEffect(() => {
    viewportRef.current = viewport;
  }, [viewport]);

  useEffect(() => {
    if (!onViewportChange || fitRequestId <= 0) return;
    const prev = lastFittedRef.current;
    if (
      prev &&
      prev.requestId === fitRequestId &&
      prev.width === size.width &&
      prev.height === size.height
    ) {
      return;
    }
    lastFittedRef.current = { requestId: fitRequestId, width: size.width, height: size.height };
    const evalForFit = evaluated.errors.length > 0 ? lastValidEvaluated : evaluated;
    const bounds = computeDocumentBounds(document, evalForFit);
    onViewportChange(fitBoundsInViewport(bounds, size.width, size.height));
  }, [document, evaluated, fitRequestId, lastValidEvaluated, onViewportChange, size.height, size.width]);

  useEffect(() => {
    const svg = svgRef.current;
    if (!svg || !onViewportChange) return;
    const handleWheel = (event: WheelEvent) => {
      event.preventDefault();
      const rect = svg.getBoundingClientRect();
      const next = viewportFromWheelEvent(event, viewportRef.current, rect);
      onViewportChange(next);
      onPointerMoveDoc(
        screenToDoc({ x: event.clientX - rect.left, y: event.clientY - rect.top }, next),
      );
    };
    svg.addEventListener('wheel', handleWheel, { passive: false });
    return () => svg.removeEventListener('wheel', handleWheel);
  }, [onViewportChange, onPointerMoveDoc]);

  useEffect(() => {
    const element = containerRef.current;
    if (!element) return;
    const updateSize = () => {
      const rect = element.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        const nextWidth = Math.max(100, Math.floor(rect.width - RULER_SIZE_PX));
        const nextHeight = Math.max(100, Math.floor(rect.height - RULER_SIZE_PX));
        setSize((prev) =>
          prev.width === nextWidth && prev.height === nextHeight
            ? prev
            : { width: nextWidth, height: nextHeight },
        );
      }
    };
    updateSize();
    window.addEventListener('resize', updateSize);
    if (typeof ResizeObserver === 'undefined') {
      return () => window.removeEventListener('resize', updateSize);
    }
    const observer = new ResizeObserver(updateSize);
    observer.observe(element);
    return () => {
      window.removeEventListener('resize', updateSize);
      observer.disconnect();
    };
  }, []);

  useEffect(() => {
    const element = containerRef.current;
    if (!element || fitRequestId <= 0) return;
    const syncBoardSize = () => {
      const rect = element.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        const nextWidth = Math.max(100, Math.floor(rect.width - RULER_SIZE_PX));
        const nextHeight = Math.max(100, Math.floor(rect.height - RULER_SIZE_PX));
        setSize((prev) =>
          prev.width === nextWidth && prev.height === nextHeight
            ? prev
            : { width: nextWidth, height: nextHeight },
        );
      }
    };
    syncBoardSize();
  }, [fitRequestId]);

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

  const isDraftingTool =
    tool === ToolKind.Point || tool === ToolKind.Line || tool === ToolKind.Spline;

  const computeSnap = (rawDoc: Vec2, excludePointId?: Id): SnapTarget | null => {
    return findSnapTargetDoc(document, activeEval, rawDoc, {
      radiusMm: 10 / viewport.pxPerMm,
      gridStepMm: snapSettings.gridStepMm,
      enableEndpoint: snapSettings.endpoint,
      enableMidpoint: snapSettings.midpoint,
      enableGrid: snapSettings.grid,
      excludePointId,
    });
  };

  const handlePointPointerDown = (event: React.PointerEvent<SVGGElement>, pointId: Id) => {
    if (event.button !== 0) return;
    event.stopPropagation();
    const docPt = clientToDoc(event.clientX, event.clientY);
    if (!docPt) return;
    if (isDraftingTool && onDraftAddPoint) {
      const point = document.points.find((p) => p.id === pointId);
      const piece = point ? pieceById.get(point.pieceId) : undefined;
      const resolved = activeEval.points.get(pointId);
      if (piece && resolved) {
        onDraftAddPoint(
          { x: piece.placement.x + resolved.x.value, y: piece.placement.y + resolved.y.value },
          pointId,
        );
      }
      return;
    }
    if (tool !== ToolKind.Select) return;
    onSelect({ kind: 'point', id: pointId });
    dragRef.current = beginPointDrag(document, pointId, docPt);
    onBeginDrag?.();
  };

  const handleSvgPointerDown = (event: React.PointerEvent<SVGSVGElement>) => {
    if (event.button === 1 || (event.button === 0 && event.altKey)) {
      event.preventDefault();
      panRef.current = beginMousePan(viewport, { x: event.clientX, y: event.clientY });
      return;
    }
    if (event.button === 0 && tool === ToolKind.Lasso) {
      const docPt = clientToDoc(event.clientX, event.clientY);
      if (!docPt) return;
      const started = beginLasso(docPt);
      lassoDraftRef.current = started;
      setDrawingLassoPath(started);
      return;
    }
    if (event.button === 0 && isDraftingTool && onDraftAddPoint) {
      const docPt = clientToDoc(event.clientX, event.clientY);
      if (!docPt) return;
      const snap = computeSnap(docPt);
      onDraftAddPoint(snap ? snap.point : docPt, snap?.targetPointId);
    }
  };

  const handlePointerMove = (event: React.PointerEvent<SVGSVGElement>) => {
    if (panRef.current && onViewportChange) {
      const next = updateMousePan(panRef.current, { x: event.clientX, y: event.clientY });
      onViewportChange(next);
      const svg = svgRef.current;
      if (svg) {
        const rect = svg.getBoundingClientRect();
        onPointerMoveDoc(
          screenToDoc({ x: event.clientX - rect.left, y: event.clientY - rect.top }, next),
        );
      }
      return;
    }
    const docPt = clientToDoc(event.clientX, event.clientY);
    if (!docPt) return;
    onPointerMoveDoc(docPt);

    if (lassoDraftRef.current) {
      const nextPath = appendLassoPoint(
        lassoDraftRef.current,
        docPt,
        Math.max(1, 3 / viewport.pxPerMm),
      );
      lassoDraftRef.current = nextPath;
      setDrawingLassoPath(nextPath);
      return;
    }

    if (isDraftingTool) {
      onActiveSnapChange?.(computeSnap(docPt));
    } else if (activeSnap) {
      onActiveSnapChange?.(null);
    }

    if (dragRef.current && onPreviewDocument) {
      const snap = computeSnap(docPt, dragRef.current.pointId);
      onActiveSnapChange?.(snap);
      onPreviewDocument(applyPointDragDelta(dragRef.current, snap ? snap.point : docPt));
    }
  };

  const handlePointerUp = (event: React.PointerEvent<SVGSVGElement>) => {
    if (panRef.current) {
      panRef.current = null;
      return;
    }
    if (lassoDraftRef.current) {
      const docPt = clientToDoc(event.clientX, event.clientY);
      const finalPath = docPt
        ? appendLassoPoint(lassoDraftRef.current, docPt, 0.5)
        : lassoDraftRef.current;
      lassoDraftRef.current = null;
      setDrawingLassoPath(null);
      if (finalPath.length >= 3 && onCompleteLasso) {
        const lassoSelection = selectInLassoDoc(document, activeEval, finalPath);
        onCompleteLasso(finalPath, lassoSelection);
      }
      return;
    }
    if (!dragRef.current) return;
    const session = dragRef.current;
    dragRef.current = null;
    const docPt = clientToDoc(event.clientX, event.clientY) ?? session.startDocPoint;
    const finalDoc = finishPointDrag(applyPointDragDelta(session, docPt));
    onCommitDragDocument?.(finalDoc);
  };

  const handleFitView = () => {
    if (!onViewportChange) return;
    const bounds = computeDocumentBounds(document, activeEval);
    onViewportChange(fitBoundsInViewport(bounds, size.width, size.height));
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
          onPointerDown={handleSvgPointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerLeave={() => {
            panRef.current = null;
            onPointerMoveDoc(null);
          }}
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
                return (
                  <Curve
                    key={`ghost-${segment.id}`}
                    segment={segment}
                    piece={piece}
                    evaluated={dragGhostEvaluated}
                    selected={false}
                    ghost
                  />
                );
              })}
            </g>
          )}

          {document.pieces.map((piece) => {
            const isModified = piece.id === lastModifiedPieceId;
            return (
              <g
                key={`label-${piece.id}`}
                className={`cad-piece-label${isModified ? ' is-modified' : ''}`}
                data-piece-id={piece.id}
              >
                <text x={piece.placement.x + 4} y={piece.placement.y - 6} className="cad-piece-name">
                  {piece.name}
                  {isModified ? ' · 수정됨' : ''}
                </text>
              </g>
            );
          })}

          {document.segments
            .filter((seg) => showGuides || seg.role !== SegmentRole.Guide)
            .map((segment) => {
              const piece = pieceById.get(segment.pieceId);
              if (!piece) return null;
              const isSelected =
                (selection.kind === 'segment' && selection.id === segment.id) ||
                compareSegments[0] === segment.id ||
                compareSegments[1] === segment.id;
              return (
                <Curve
                  key={segment.id}
                  segment={segment}
                  piece={piece}
                  evaluated={activeEval}
                  selected={isSelected}
                  onSelect={(nextSel) => {
                    if (tool === ToolKind.Measure && nextSel.kind === 'segment') {
                      onPickCompareSegment?.(nextSel.id);
                    }
                    onSelect(nextSel);
                  }}
                />
              );
            })}

          {pieceErrors.map((err, index) => {
            if (err.field.kind !== 'piece' || !('at' in err.error) || !err.error.at) return null;
            const piece = pieceById.get(err.field.id);
            if (!piece) return null;
            const wx = piece.placement.x + err.error.at.x;
            const wy = piece.placement.y + err.error.at.y;
            const label =
              err.error.code === 'open-outline' ? '! 열린 외곽선' : '! 자기 교차';
            return (
              <g
                key={`piece-err-${index}`}
                data-error-code={err.error.code}
                transform={`translate(${wx}, ${wy})`}
                className="cad-error-marker"
              >
                <circle cx={0} cy={0} r={pointRadiusMm * 2.2} className="cad-error-ring" />
                <text x={pointRadiusMm * 2.8} y={-pointRadiusMm} className="cad-error-label">
                  {label}
                </text>
              </g>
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
          {draftPointIds.length > 0 && (
            <g className="cad-draft-preview" aria-hidden="true">
              {(() => {
                const pts = draftPointIds
                  .map((id) => {
                    const pt = document.points.find((p) => p.id === id);
                    const piece = pt ? pieceById.get(pt.pieceId) : undefined;
                    const resolved = activeEval.points.get(id);
                    if (!piece || !resolved) return null;
                    return {
                      x: piece.placement.x + resolved.x.value,
                      y: piece.placement.y + resolved.y.value,
                    };
                  })
                  .filter((p): p is Vec2 => p !== null);
                if (pointerDoc) {
                  pts.push(activeSnap ? activeSnap.point : pointerDoc);
                }
                if (pts.length < 2) return null;
                const first = pts[0]!;
                const d =
                  `M ${first.x} ${first.y} ` +
                  pts
                    .slice(1)
                    .map((p) => `L ${p.x} ${p.y}`)
                    .join(' ');
                return <path d={d} className="cad-draft-line" />;
              })()}
            </g>
          )}

          {activeSnap && (
            <g
              className="cad-snap-indicator"
              transform={`translate(${activeSnap.point.x}, ${activeSnap.point.y})`}
              aria-hidden="true"
            >
              <circle cx={0} cy={0} r={pointRadiusMm * 2.1} className="cad-snap-ring" />
              <text x={pointRadiusMm * 2.6} y={-pointRadiusMm} className="cad-snap-text">
                {activeSnap.kind === 'endpoint'
                  ? `${activeSnap.label} · ${connectMode === 'connect' ? '연결' : '정렬'}`
                  : activeSnap.label}
              </text>
            </g>
          )}
          <LassoOverlay
            document={document}
            evaluated={activeEval}
            activePath={drawingLassoPath ?? activeLasso?.path ?? null}
            drawing={drawingLassoPath !== null}
            selection={drawingLassoPath ? null : (activeLasso?.selection ?? null)}
            showNumbers={showLassoNumbers}
            previewDocument={assistPreview?.next ?? null}
            previewEvaluated={assistPreviewEvaluated}
            annotations={document.annotations ?? []}
            radiusMm={pointRadiusMm}
            onPickCandidate={onPickLassoCandidate}
            onSelectAnnotation={onSelectAnnotation}
          />
        </svg>
        {renderBubbleOverlay ? renderBubbleOverlay(size) : bubbleOverlay}
        {onViewportChange && (
          <div className="zoom-controls" role="group" aria-label="화면 확대 및 이동 제어">
            <button
              type="button"
              className="btn btn-sm"
              aria-label="축소"
              onClick={() =>
                onViewportChange(zoomViewportCentered(viewport, 0.8, size.width, size.height))
              }
            >
              −
            </button>
            <span className="zoom-readout" aria-label="현재 배율">
              {Math.round((viewport.pxPerMm / 3.7795) * 100)}%
            </span>
            <button
              type="button"
              className="btn btn-sm"
              aria-label="확대"
              onClick={() =>
                onViewportChange(zoomViewportCentered(viewport, 1.25, size.width, size.height))
              }
            >
              +
            </button>
            <button
              type="button"
              className="btn btn-sm"
              aria-label="화면 맞춤"
              onClick={handleFitView}
            >
              맞춤
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
