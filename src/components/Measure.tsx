import type { EvaluatedDocument, Id, PatternDocument } from '../model/document';
import { compareSegmentsDoc, formatDisplayLength } from '../ui/coreAdapter';

interface MeasureProps {
  document: PatternDocument;
  evaluated: EvaluatedDocument;
  segmentIds: readonly [Id | null, Id | null];
  onSelectCompareSegments: (next: [Id | null, Id | null]) => void;
}

export function Measure({
  document,
  evaluated,
  segmentIds,
  onSelectCompareSegments,
}: MeasureProps) {
  const [segA, segB] = segmentIds;
  const pieceById = new Map(document.pieces.map((p) => [p.id, p]));
  const comparison =
    segA && segB ? compareSegmentsDoc(document, evaluated, segA, segB) : null;

  const formatSignedDiff = (mm: number) => {
    if (Math.abs(mm) < 0.005) return `0 ${document.displayUnit}`;
    const prefix = mm > 0 ? '+' : '-';
    return `${prefix}${formatDisplayLength(Math.abs(mm), document.displayUnit)}`;
  };

  const describeSegment = (id: Id) => {
    const seg = document.segments.find((s) => s.id === id);
    if (!seg) return id;
    const pieceName = pieceById.get(seg.pieceId)?.name ?? seg.pieceId;
    return `${pieceName} · ${seg.id}`;
  };

  return (
    <section className="panel-section" aria-label="두 선 길이 비교">
      <h2>두 선 길이 비교</h2>
      <div className="measure-stack">
        <label className="inspector-label">
          <span>선 A</span>
          <select
            className="field-input"
            aria-label="첫 번째 비교 선"
            value={segA ?? ''}
            onChange={(e) => onSelectCompareSegments([e.target.value || null, segB])}
          >
            <option value="">선택하세요</option>
            {document.segments.map((seg) => (
              <option key={seg.id} value={seg.id}>
                {describeSegment(seg.id)}
              </option>
            ))}
          </select>
        </label>

        <label className="inspector-label">
          <span>선 B</span>
          <select
            className="field-input"
            aria-label="두 번째 비교 선"
            value={segB ?? ''}
            onChange={(e) => onSelectCompareSegments([segA, e.target.value || null])}
          >
            <option value="">선택하세요</option>
            {document.segments.map((seg) => (
              <option key={seg.id} value={seg.id}>
                {describeSegment(seg.id)}
              </option>
            ))}
          </select>
        </label>

        {comparison ? (
          <div className="measure-results">
            <div className="measure-row">
              <span>선 A 길이</span>
              <strong>{formatDisplayLength(comparison.lengthAMm, document.displayUnit)}</strong>
            </div>
            <div className="measure-row">
              <span>선 B 길이</span>
              <strong>{formatDisplayLength(comparison.lengthBMm, document.displayUnit)}</strong>
            </div>
            <div className="measure-row measure-diff" aria-label="두 선 길이 차이">
              <span>길이 차이 (A − B)</span>
              <strong>{formatSignedDiff(comparison.diff)}</strong>
            </div>
          </div>
        ) : (
          <p className="muted">비교할 두 선을 고르거나 도구에서 ‘비교 측정’으로 클릭하세요.</p>
        )}
      </div>
    </section>
  );
}
