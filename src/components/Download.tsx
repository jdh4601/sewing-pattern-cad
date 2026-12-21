import { useState } from 'react';

import type { EvaluatedDocument, Id, PatternDocument } from '../model/document';
import { writeDxfDoc } from '../ui/coreAdapter';
import type { DownloadFileFn } from '../ui/downloadHelper';
import { triggerBrowserDownload } from '../ui/downloadHelper';
import { formatGeometryError } from '../ui/formulaErrors';

interface DownloadProps {
  document: PatternDocument;
  evaluated: EvaluatedDocument;
  activePieceId: Id | null;
  onDownloadFile?: DownloadFileFn;
}

export function Download({
  document,
  evaluated,
  activePieceId,
  onDownloadFile = triggerBrowserDownload,
}: DownloadProps) {
  const [includeCheckLines, setIncludeCheckLines] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const targetPiece =
    document.pieces.find((p) => p.id === activePieceId) ?? document.pieces[0] ?? null;
  const hasFormulaErrors = evaluated.errors.length > 0;
  const disabled = !targetPiece || hasFormulaErrors;

  const handleDownload = () => {
    if (!targetPiece || hasFormulaErrors) return;
    const result = writeDxfDoc(document, evaluated, {
      pieceIds: [targetPiece.id],
      includeCheckLines,
    });
    if (!result.ok) {
      setErrorMessage(formatGeometryError(result.error));
      return;
    }
    setErrorMessage(null);
    onDownloadFile(`${targetPiece.name}.dxf`, result.value, 'application/dxf');
  };

  return (
    <div className="download-inline">
      <label className="checkbox-inline">
        <input
          type="checkbox"
          checked={includeCheckLines}
          onChange={(e) => setIncludeCheckLines(e.target.checked)}
        />
        <span>100 mm 기준선</span>
      </label>
      <button
        type="button"
        className="btn"
        aria-label="현재 조각 DXF 내려받기"
        disabled={disabled}
        title={
          hasFormulaErrors
            ? '수식 오류를 먼저 해결해야 DXF를 내려받을 수 있습니다.'
            : '현재 선택한 조각을 DXF 파일로 내려받습니다.'
        }
        onClick={handleDownload}
      >
        DXF 내려받기
      </button>
      {errorMessage && (
        <span className="field-error" role="alert">
          {errorMessage}
        </span>
      )}
    </div>
  );
}
