import { useState } from 'react';

import type { DocumentError, EvaluatedDocument, Id, PatternDocument } from '../model/document';
import { checkExportReadinessDoc, writeDxfDoc, writePdfDoc } from '../ui/coreAdapter';
import type { DownloadFileFn } from '../ui/downloadHelper';
import { triggerBrowserDownload } from '../ui/downloadHelper';
import { formatAnyDocumentError, formatGeometryError } from '../ui/formulaErrors';

type ExportFormat = 'dxf' | 'pdf-single' | 'pdf-a4';

interface ExportProps {
  document: PatternDocument;
  evaluated: EvaluatedDocument;
  pieceErrors: readonly DocumentError[];
  onClose: () => void;
  onOpenPrintHelp: () => void;
  onDownloadFile?: DownloadFileFn;
}

export function Export({
  document,
  evaluated,
  pieceErrors,
  onClose,
  onOpenPrintHelp,
  onDownloadFile = triggerBrowserDownload,
}: ExportProps) {
  const [selectedPieceIds, setSelectedPieceIds] = useState<Id[]>(() =>
    document.pieces.map((p) => p.id),
  );
  const [format, setFormat] = useState<ExportFormat>('dxf');
  const [includeCheckLines, setIncludeCheckLines] = useState(true);
  const [busy, setBusy] = useState(false);
  const [exportError, setExportError] = useState<string | null>(null);

  const readiness = checkExportReadinessDoc(document, evaluated, selectedPieceIds);
  const baseName = document.meta.title.trim().replace(/[\\/:*?"<>|]+/g, '_') || 'pattern';

  const togglePiece = (id: Id) => {
    setSelectedPieceIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  };

  const handleExport = async () => {
    if (!readiness.ok || busy) return;
    setExportError(null);

    if (format === 'dxf') {
      const result = writeDxfDoc(document, evaluated, {
        pieceIds: selectedPieceIds,
        includeCheckLines,
      });
      if (!result.ok) {
        setExportError(formatGeometryError(result.error));
        return;
      }
      onDownloadFile(`${baseName}.dxf`, result.value, 'application/dxf');
      return;
    }

    setBusy(true);
    try {
      const pdfResult = await writePdfDoc(document, evaluated, {
        pieceIds: selectedPieceIds,
        mode: format === 'pdf-single' ? 'single' : 'a4-tiled',
      });
      if (!pdfResult.ok) {
        setExportError(formatGeometryError(pdfResult.error));
        return;
      }
      const suffix = format === 'pdf-single' ? '1to1' : 'A4-tiled';
      onDownloadFile(`${baseName}-${suffix}.pdf`, pdfResult.value, 'application/pdf');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="modal-backdrop" role="presentation">
      <div className="modal-card" role="dialog" aria-modal="true" aria-label="도면 내보내기">
        <h2>도면 내보내기 (DXF · 실물 크기 PDF)</h2>

        <p className="muted">
          {document.meta.seamAllowanceIncluded ? '시접 포함' : '시접 미포함 (완성선 기준)'}
          {document.meta.practiceOnly ? ' · 연습용 도면' : ''}
        </p>

        <fieldset className="export-fieldset">
          <legend>내보낼 조각 선택</legend>
          <div className="export-piece-list">
            {document.pieces.map((piece) => {
              const hasErr = pieceErrors.some(
                (e) => e.field.kind === 'piece' && e.field.id === piece.id,
              );
              return (
                <label key={piece.id} className="checkbox-inline">
                  <input
                    type="checkbox"
                    checked={selectedPieceIds.includes(piece.id)}
                    onChange={() => togglePiece(piece.id)}
                  />
                  <span>
                    {piece.name} {hasErr ? '(외곽선 오류)' : '(정상)'}
                  </span>
                </label>
              );
            })}
          </div>
        </fieldset>

        <fieldset className="export-fieldset">
          <legend>출력 형식</legend>
          <div className="export-radio-list">
            <label className="checkbox-inline">
              <input
                type="radio"
                name="export-format"
                checked={format === 'dxf'}
                onChange={() => setFormat('dxf')}
              />
              <span>DXF (2D 교환용 · mm · 닫힌 외곽선 / 열린 보조선)</span>
            </label>
            <label className="checkbox-inline">
              <input
                type="radio"
                name="export-format"
                checked={format === 'pdf-single'}
                onChange={() => setFormat('pdf-single')}
              />
              <span>PDF 실물 크기 (1:1 단일 페이지)</span>
            </label>
            <label className="checkbox-inline">
              <input
                type="radio"
                name="export-format"
                checked={format === 'pdf-a4'}
                onChange={() => setFormat('pdf-a4')}
              />
              <span>PDF A4 분할 (10 mm 겹침 · 맞춤 표시)</span>
            </label>
          </div>
        </fieldset>

        <label className="checkbox-inline">
          <input
            type="checkbox"
            checked={includeCheckLines}
            onChange={(e) => setIncludeCheckLines(e.target.checked)}
          />
          <span>가로·세로 100 mm 검사용 기준선 포함</span>
        </label>

        {!readiness.ok && (
          <div className="export-blocked" role="alert">
            <strong>출력 차단 사유</strong>
            <ul>
              {readiness.reasons.map((reason, idx) => (
                <li key={`${reason.field.kind}-${reason.field.id}-${idx}`}>
                  {formatAnyDocumentError(reason.error)}
                </li>
              ))}
            </ul>
          </div>
        )}

        {exportError && (
          <p className="field-error" role="alert">
            {exportError}
          </p>
        )}

        <div className="modal-actions">
          <button
            type="button"
            className="btn"
            aria-label="인쇄 안내 보기"
            onClick={onOpenPrintHelp}
          >
            인쇄 안내
          </button>
          <button type="button" className="btn" aria-label="내보내기 닫기" onClick={onClose}>
            닫기
          </button>
          <button
            type="button"
            className="btn btn-primary"
            aria-label="내보내기 실행"
            disabled={!readiness.ok || busy}
            onClick={handleExport}
          >
            {busy ? '생성 중...' : '내보내기'}
          </button>
        </div>
      </div>
    </div>
  );
}
