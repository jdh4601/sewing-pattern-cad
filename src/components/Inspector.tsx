import { useRef, useState } from 'react';

import type {
  Coordinate,
  DisplayUnit,
  DocumentError,
  EvaluatedDocument,
  FieldRef,
  Id,
  PatternDocument,
  PatternPoint,
  ResolvedAxis,
  SegmentRole,
} from '../model/document';
import { SegmentKind } from '../model/document';
import { measureSegmentDoc } from '../ui/coreAdapter';
import { formatAnyDocumentError, formatGeometryError, isImeComposing } from '../ui/formulaErrors';
import type { Selection } from '../ui/state/types';

interface InspectorProps {
  document: PatternDocument;
  evaluated: EvaluatedDocument;
  selection: Selection;
  onUpdatePointCoord: (pointId: Id, axis: 'x' | 'y', coordinate: Coordinate) => void;
  onResetPointOffset: (pointId: Id, axis: 'x' | 'y') => void;
  onToggleAxisLock: (pointId: Id, axis: 'x' | 'y', locked: boolean) => void;
  onUpdateSegmentRole?: (segmentId: Id, role: SegmentRole) => void;
  onSelectError: (field: FieldRef) => void;
}

function formatNum(mm: number, unit: DisplayUnit): string {
  const value = unit === 'cm' ? mm / 10 : mm;
  const rounded = Math.round(value * 100) / 100;
  return Number.isInteger(rounded) ? String(rounded) : String(rounded);
}

function formatSigned(mm: number, unit: DisplayUnit): string {
  const num = formatNum(Math.abs(mm), unit);
  if (Math.abs(mm) < 1e-9) return '0';
  return mm > 0 ? `+${num}` : `-${num}`;
}

function parseDisplayToMm(raw: string, unit: DisplayUnit): number | null {
  const parsed = Number(raw.trim());
  if (!Number.isFinite(parsed)) return null;
  return unit === 'cm' ? parsed * 10 : parsed;
}

function getPointStateBadge(point: PatternPoint): { symbol: string; label: string; className: string } {
  const isFormula = point.x.kind === 'formula' || point.y.kind === 'formula';
  if (!isFormula) {
    return { symbol: '○', label: '자유점', className: 'state-free' };
  }
  const hasOffset =
    (point.x.kind === 'formula' && Math.abs(point.x.offset) > 1e-9) ||
    (point.y.kind === 'formula' && Math.abs(point.y.offset) > 1e-9);
  if (hasOffset) {
    return { symbol: '◆+', label: '보정점', className: 'state-corrected' };
  }
  return { symbol: '◇', label: '수식점', className: 'state-formula' };
}

function AxisEditor({
  pointId,
  axis,
  coord,
  resolved,
  unit,
  error,
  onUpdateCoord,
  onResetOffset,
  onToggleLock,
}: {
  pointId: Id;
  axis: 'x' | 'y';
  coord: Coordinate;
  resolved: ResolvedAxis | undefined;
  unit: DisplayUnit;
  error: DocumentError | undefined;
  onUpdateCoord: (pointId: Id, axis: 'x' | 'y', coordinate: Coordinate) => void;
  onResetOffset: (pointId: Id, axis: 'x' | 'y') => void;
  onToggleLock: (pointId: Id, axis: 'x' | 'y', locked: boolean) => void;
}) {
  const axisLabel = axis.toUpperCase();
  const [exprDraft, setExprDraft] = useState<string | null>(null);
  const [offsetDraft, setOffsetDraft] = useState<string | null>(null);
  const [freeDraft, setFreeDraft] = useState<string | null>(null);
  const composingRef = useRef(false);

  if (coord.kind === 'free') {
    const commitFree = () => {
      if (freeDraft === null) return;
      const mm = parseDisplayToMm(freeDraft, unit);
      if (mm !== null) {
        onUpdateCoord(pointId, axis, { kind: 'free', value: mm });
      }
      setFreeDraft(null);
    };

    return (
      <div className="inspector-axis">
        <div className="inspector-axis-header">
          <strong>{axisLabel}축 (자유)</strong>
          <button
            type="button"
            className="btn btn-sm"
            aria-label={`${axisLabel}축 수식으로 전환`}
            onClick={() =>
              onUpdateCoord(pointId, axis, {
                kind: 'formula',
                expression: String(coord.value),
                offset: 0,
                locked: false,
              })
            }
          >
            수식으로 전환
          </button>
        </div>
        <div className="field-row">
          <input
            type="text"
            inputMode="decimal"
            className="field-input field-number"
            aria-label={`${axisLabel}축 좌표`}
            value={freeDraft ?? formatNum(coord.value, unit)}
            onCompositionStart={() => { composingRef.current = true; }}
            onCompositionEnd={() => { composingRef.current = false; }}
            onChange={(e) => setFreeDraft(e.target.value)}
            onBlur={commitFree}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !isImeComposing(e, composingRef.current)) commitFree();
              if (e.key === 'Escape') setFreeDraft(null);
            }}
          />
          <span className="field-unit">{unit}</span>
        </div>
      </div>
    );
  }

  const base = resolved?.base ?? 0;
  const offset = coord.offset;
  const result = resolved?.value ?? base + offset;
  const summaryText = `수식값 ${formatNum(base, unit)} · 보정 ${formatSigned(offset, unit)} · 결과 ${formatNum(result, unit)} ${unit}`;

  const commitExpr = () => {
    if (exprDraft === null) return;
    if (exprDraft !== coord.expression) {
      onUpdateCoord(pointId, axis, { ...coord, expression: exprDraft });
    }
    setExprDraft(null);
  };

  const commitOffset = () => {
    if (offsetDraft === null) return;
    const mm = parseDisplayToMm(offsetDraft, unit);
    if (mm !== null) {
      onUpdateCoord(pointId, axis, { ...coord, offset: mm });
    }
    setOffsetDraft(null);
  };

  return (
    <div className={`inspector-axis${error ? ' has-error' : ''}`}>
      <div className="inspector-axis-header">
        <strong>{axisLabel}축 (수식)</strong>
        <div className="inspector-axis-actions">
          <button
            type="button"
            className={`btn btn-sm${coord.locked ? ' btn-active' : ''}`}
            aria-label={coord.locked ? `${axisLabel}축 잠금 해제` : `${axisLabel}축 잠금`}
            aria-pressed={coord.locked}
            onClick={() => onToggleLock(pointId, axis, !coord.locked)}
          >
            {coord.locked ? '잠금됨' : '잠금'}
          </button>
          <button
            type="button"
            className="btn btn-sm"
            aria-label={`${axisLabel}축 보정 초기화`}
            disabled={Math.abs(coord.offset) < 1e-9}
            onClick={() => onResetOffset(pointId, axis)}
          >
            보정 초기화
          </button>
        </div>
      </div>

      <p className="inspector-summary">{summaryText}</p>

      <label className="inspector-label">
        <span>수식</span>
        <input
          type="text"
          className="field-input field-expr"
          aria-label={`${axisLabel}축 수식`}
          value={exprDraft ?? coord.expression}
          onCompositionStart={() => { composingRef.current = true; }}
          onCompositionEnd={() => { composingRef.current = false; }}
          onChange={(e) => setExprDraft(e.target.value)}
          onBlur={commitExpr}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !isImeComposing(e, composingRef.current)) commitExpr();
            if (e.key === 'Escape') setExprDraft(null);
          }}
        />
      </label>

      <div className="field-row">
        <label className="inspector-inline-label">
          <span>보정량</span>
          <input
            type="text"
            inputMode="decimal"
            className="field-input field-number"
            aria-label={`${axisLabel}축 보정량`}
            disabled={coord.locked}
            value={offsetDraft ?? formatNum(coord.offset, unit)}
            onCompositionStart={() => { composingRef.current = true; }}
            onCompositionEnd={() => { composingRef.current = false; }}
            onChange={(e) => setOffsetDraft(e.target.value)}
            onBlur={commitOffset}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !isImeComposing(e, composingRef.current)) commitOffset();
              if (e.key === 'Escape') setOffsetDraft(null);
            }}
          />
        </label>
        <span className="field-unit">{unit}</span>
        <button
          type="button"
          className="btn btn-sm"
          aria-label={`${axisLabel}축 수식 제거`}
          onClick={() => onUpdateCoord(pointId, axis, { kind: 'free', value: result })}
        >
          수식 제거
        </button>
      </div>

      {error && (
        <p className="field-error" role="alert">
          {formatAnyDocumentError(error.error)}
        </p>
      )}
    </div>
  );
}

export function Inspector({
  document,
  evaluated,
  selection,
  onUpdatePointCoord,
  onResetPointOffset,
  onToggleAxisLock,
  onUpdateSegmentRole,
  onSelectError,
}: InspectorProps) {
  const selectedPoint =
    selection.kind === 'point'
      ? document.points.find((p) => p.id === selection.id) ?? null
      : null;

  const selectedSegment =
    selection.kind === 'segment'
      ? document.segments.find((s) => s.id === selection.id) ?? null
      : null;

  const segmentMeasurement = selectedSegment
    ? measureSegmentDoc(selectedSegment, evaluated)
    : null;

  const findPointAxisError = (pointId: Id, axis: 'x' | 'y') =>
    evaluated.errors.find(
      (e) => e.field.kind === 'point' && e.field.id === pointId && e.field.axis === axis,
    );

  return (
    <div className="inspector-container">
      <section className="panel-section" aria-label="선택 속성">
        <h2>속성</h2>
        {selectedPoint ? (
          <div className="inspector-point">
            <div className="inspector-point-header">
              <strong>{selectedPoint.label ?? selectedPoint.id}</strong>
              {(() => {
                const badge = getPointStateBadge(selectedPoint);
                return (
                  <span className={`badge ${badge.className}`}>
                    {badge.symbol} {badge.label}
                  </span>
                );
              })()}
            </div>
            <AxisEditor
              pointId={selectedPoint.id}
              axis="x"
              coord={selectedPoint.x}
              resolved={evaluated.points.get(selectedPoint.id)?.x}
              unit={document.displayUnit}
              error={findPointAxisError(selectedPoint.id, 'x')}
              onUpdateCoord={onUpdatePointCoord}
              onResetOffset={onResetPointOffset}
              onToggleLock={onToggleAxisLock}
            />
            <AxisEditor
              pointId={selectedPoint.id}
              axis="y"
              coord={selectedPoint.y}
              resolved={evaluated.points.get(selectedPoint.id)?.y}
              unit={document.displayUnit}
              error={findPointAxisError(selectedPoint.id, 'y')}
              onUpdateCoord={onUpdatePointCoord}
              onResetOffset={onResetPointOffset}
              onToggleLock={onToggleAxisLock}
            />
          </div>
        ) : selectedSegment ? (
          <div className="inspector-segment">
            <div className="inspector-point-header">
              <strong>{selectedSegment.id}</strong>
              <span className="badge">
                {selectedSegment.kind === SegmentKind.Spline ? '보간 곡선' : '직선'}
              </span>
            </div>
            <p className="inspector-summary" aria-label="선택한 선의 실측 길이">
              실측 길이:{' '}
              {segmentMeasurement && !segmentMeasurement.error
                ? `${formatNum(segmentMeasurement.lengthMm, document.displayUnit)} ${document.displayUnit}`
                : '계산 불가'}
            </p>
            <p className="muted">
              기준점 {selectedSegment.pointIds.length}개 · 출력 근사 선분{' '}
              {segmentMeasurement?.flattenedCount ?? 0}개 (확대율 무관)
            </p>
            {onUpdateSegmentRole && (
              <label className="inspector-label">
                <span>선 종류</span>
                <select
                  className="field-input"
                  aria-label="선 종류 선택"
                  value={selectedSegment.role}
                  onChange={(e) =>
                    onUpdateSegmentRole(selectedSegment.id, e.target.value as SegmentRole)
                  }
                >
                  <option value="outline">외곽선</option>
                  <option value="centerline">중심선</option>
                  <option value="guide">보조선</option>
                </select>
              </label>
            )}
            {segmentMeasurement?.error && (
              <p className="field-error" role="alert">
                {formatGeometryError(segmentMeasurement.error)}
              </p>
            )}
          </div>
        ) : (
          <p className="muted">작업 영역에서 점이나 선을 선택하세요.</p>
        )}
      </section>

      {evaluated.errors.length > 0 && (
        <section className="panel-section panel-errors" aria-label="문서 오류 목록">
          <h2>오류 ({evaluated.errors.length})</h2>
          <ul className="error-list">
            {evaluated.errors.map((docError, index) => (
              <li key={`${docError.field.kind}-${docError.field.id}-${index}`}>
                <button
                  type="button"
                  className="error-jump-btn"
                  onClick={() => onSelectError(docError.field)}
                >
                  {formatAnyDocumentError(docError.error)}
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
