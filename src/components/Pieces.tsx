import { useRef, useState } from 'react';

import type { DocumentError, Id, PatternDocument, Piece, Vec2 } from '../model/document';
import { formatAnyDocumentError, isImeComposing } from '../ui/formulaErrors';

interface PiecesProps {
  document: PatternDocument;
  pieceErrors: readonly DocumentError[];
  activePieceId: Id | null;
  lastModifiedPieceId: Id | null;
  showGuides: boolean;
  onSelectPiece: (pieceId: Id) => void;
  onRenamePiece: (pieceId: Id, name: string) => void;
  onMovePiece: (pieceId: Id, placement: Vec2) => void;
  onSetCenterline: (pieceId: Id, segmentId: Id | undefined) => void;
  onToggleGuides: () => void;
  onToggleUnit: () => void;
  onDuplicateDocument: () => void;
  onJumpToError: (error: DocumentError) => void;
}

function PieceCard({
  piece,
  document,
  errors,
  active,
  modified,
  onSelect,
  onRename,
  onMove,
  onSetCenterline,
  onJumpToError,
}: {
  piece: Piece;
  document: PatternDocument;
  errors: readonly DocumentError[];
  active: boolean;
  modified: boolean;
  onSelect: () => void;
  onRename: (name: string) => void;
  onMove: (placement: Vec2) => void;
  onSetCenterline: (segmentId: Id | undefined) => void;
  onJumpToError: (error: DocumentError) => void;
}) {
  const [nameDraft, setNameDraft] = useState<string | null>(null);
  const [xDraft, setXDraft] = useState<string | null>(null);
  const [yDraft, setYDraft] = useState<string | null>(null);
  const composingRef = useRef(false);

  const pieceSegments = document.segments.filter((s) => s.pieceId === piece.id);
  const unitFactor = document.displayUnit === 'cm' ? 10 : 1;

  const commitName = () => {
    if (nameDraft === null) return;
    const trimmed = nameDraft.trim();
    if (trimmed && trimmed !== piece.name) onRename(trimmed);
    setNameDraft(null);
  };

  const commitPlacement = (axis: 'x' | 'y', raw: string | null) => {
    if (raw === null) return;
    const parsed = Number(raw.trim());
    if (Number.isFinite(parsed)) {
      const mm = parsed * unitFactor;
      onMove(axis === 'x' ? { x: mm, y: piece.placement.y } : { x: piece.placement.x, y: mm });
    }
    if (axis === 'x') setXDraft(null);
    else setYDraft(null);
  };

  return (
    <li className={`piece-card${active ? ' is-active' : ''}${modified ? ' is-modified' : ''}`}>
      <div className="piece-card-top">
        <button
          type="button"
          className="piece-select-btn"
          aria-pressed={active}
          onClick={onSelect}
        >
          <strong>{piece.name}</strong>
        </button>
        <div className="piece-badges">
          {modified && <span className="badge badge-modified">수정됨</span>}
          <span className={`badge ${errors.length > 0 ? 'badge-error' : 'badge-ok'}`}>
            {errors.length > 0 ? `오류 ${errors.length}` : '정상'}
          </span>
        </div>
      </div>

      {active && (
        <div className="piece-card-body">
          <div className="field-row">
            <span className="toolbar-label">이름</span>
            <input
              type="text"
              className="field-input field-name"
              aria-label={`조각 ${piece.name} 이름`}
              value={nameDraft ?? piece.name}
              onCompositionStart={() => { composingRef.current = true; }}
              onCompositionEnd={() => { composingRef.current = false; }}
              onChange={(e) => setNameDraft(e.target.value)}
              onBlur={commitName}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !isImeComposing(e, composingRef.current)) commitName();
              }}
            />
          </div>
          <div className="field-row">
            <span className="toolbar-label">배치 X</span>
            <input
              type="text"
              inputMode="decimal"
              className="field-input toolbar-coord-input"
              aria-label={`조각 ${piece.name} 배치 X`}
              value={xDraft ?? String(Math.round((piece.placement.x / unitFactor) * 100) / 100)}
              onChange={(e) => setXDraft(e.target.value)}
              onBlur={() => commitPlacement('x', xDraft)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') commitPlacement('x', xDraft);
              }}
            />
            <span className="toolbar-label">Y</span>
            <input
              type="text"
              inputMode="decimal"
              className="field-input toolbar-coord-input"
              aria-label={`조각 ${piece.name} 배치 Y`}
              value={yDraft ?? String(Math.round((piece.placement.y / unitFactor) * 100) / 100)}
              onChange={(e) => setYDraft(e.target.value)}
              onBlur={() => commitPlacement('y', yDraft)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') commitPlacement('y', yDraft);
              }}
            />
            <span className="field-unit">{document.displayUnit}</span>
          </div>
          <label className="inspector-label">
            <span>중심선 지정</span>
            <select
              className="field-input"
              aria-label={`조각 ${piece.name} 중심선`}
              value={piece.centerlineSegmentId ?? ''}
              onChange={(e) => onSetCenterline(e.target.value || undefined)}
            >
              <option value="">지정 안 함</option>
              {pieceSegments.map((seg) => (
                <option key={seg.id} value={seg.id}>
                  {seg.id} ({seg.role === 'centerline' ? '중심선' : seg.role === 'guide' ? '보조선' : '외곽선'})
                </option>
              ))}
            </select>
          </label>
        </div>
      )}

      {errors.length > 0 && (
        <ul className="piece-error-list">
          {errors.map((err, idx) => (
            <li key={`${piece.id}-err-${idx}`}>
              <button
                type="button"
                className="error-jump-btn"
                onClick={() => onJumpToError(err)}
              >
                {formatAnyDocumentError(err.error)}
              </button>
            </li>
          ))}
        </ul>
      )}
    </li>
  );
}

export function Pieces({
  document,
  pieceErrors,
  activePieceId,
  lastModifiedPieceId,
  showGuides,
  onSelectPiece,
  onRenamePiece,
  onMovePiece,
  onSetCenterline,
  onToggleGuides,
  onToggleUnit,
  onDuplicateDocument,
  onJumpToError,
}: PiecesProps) {
  return (
    <section className="panel-section" aria-label="패턴 조각 관리">
      <div className="pieces-header">
        <h2>조각 ({document.pieces.length})</h2>
        <div className="pieces-actions">
          <button
            type="button"
            className="btn btn-sm"
            aria-label="단위 전환 (mm/cm)"
            onClick={onToggleUnit}
          >
            {document.displayUnit === 'mm' ? 'cm로 보기' : 'mm로 보기'}
          </button>
          <button
            type="button"
            className="btn btn-sm"
            aria-label="문서 복제"
            onClick={onDuplicateDocument}
          >
            복제
          </button>
        </div>
      </div>

      <label className="checkbox-inline pieces-guide-toggle">
        <input type="checkbox" checked={showGuides} onChange={onToggleGuides} />
        <span>보조선 표시</span>
      </label>

      <ul className="piece-list">
        {document.pieces.map((piece) => (
          <PieceCard
            key={piece.id}
            piece={piece}
            document={document}
            errors={pieceErrors.filter(
              (e) => e.field.kind === 'piece' && e.field.id === piece.id,
            )}
            active={activePieceId === piece.id}
            modified={lastModifiedPieceId === piece.id}
            onSelect={() => onSelectPiece(piece.id)}
            onRename={(name) => onRenamePiece(piece.id, name)}
            onMove={(placement) => onMovePiece(piece.id, placement)}
            onSetCenterline={(segId) => onSetCenterline(piece.id, segId)}
            onJumpToError={onJumpToError}
          />
        ))}
      </ul>
    </section>
  );
}
