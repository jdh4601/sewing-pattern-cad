import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import type { PatternDocument } from '../model/document';
import { DOCUMENT_FORMAT, DOCUMENT_VERSION, SegmentKind, SegmentRole } from '../model/document';
import { evaluatePatternDocument, validateDocumentPiecesDoc } from '../ui/coreAdapter';
import { createSkirtPracticeDocument } from '../ui/fixtures/skirtFixture';
import { Export } from './Export';

describe('Task 15-17: Export dialog for multi-piece DXF, 1:1 PDF, A4 tiled PDF, and blocking reasons', () => {
  it('exports_multiplePieces_asDxfAndA4TiledPdf', async () => {
    const doc = createSkirtPracticeDocument();
    const evaluated = evaluatePatternDocument(doc);
    const pieceErrors = validateDocumentPiecesDoc(doc, evaluated);
    const onDownloadFile = vi.fn();

    render(
      <Export
        document={doc}
        evaluated={evaluated}
        pieceErrors={pieceErrors}
        onClose={vi.fn()}
        onOpenPrintHelp={vi.fn()}
        onDownloadFile={onDownloadFile}
      />,
    );

    expect(screen.getByText(/시접 미포함/)).toBeTruthy();

    // DXF export
    fireEvent.click(screen.getByRole('button', { name: '내보내기 실행' }));
    await waitFor(() => expect(onDownloadFile).toHaveBeenCalledTimes(1));
    expect((onDownloadFile.mock.calls[0] as [string])[0]).toContain('.dxf');

    // Switch to A4 tiled PDF
    fireEvent.click(screen.getByLabelText('PDF A4 분할 (10 mm 겹침 · 맞춤 표시)'));
    fireEvent.click(screen.getByRole('button', { name: '내보내기 실행' }));
    await waitFor(() => expect(onDownloadFile).toHaveBeenCalledTimes(2));
    const [pdfName, pdfBytes, pdfMime] = onDownloadFile.mock.calls[1] as [string, Uint8Array, string];
    expect(pdfName).toContain('.pdf');
    expect(pdfMime).toBe('application/pdf');
    expect(pdfBytes.byteLength).toBeGreaterThan(100);
  });

  it('blocks_export_andDisplaysKoreanReasons_whenOutlineIsOpenOrFormulaBroken', () => {
    const brokenDoc: PatternDocument = {
      format: DOCUMENT_FORMAT,
      version: DOCUMENT_VERSION,
      displayUnit: 'mm',
      meta: { title: '차단 시험', practiceOnly: true, seamAllowanceIncluded: false },
      dimensions: [],
      variables: [{ id: 'v1', name: '오류', expression: '10 / 0' }],
      points: [
        { id: 'p1', pieceId: 'pc1', x: { kind: 'free', value: 0 }, y: { kind: 'free', value: 0 } },
        { id: 'p2', pieceId: 'pc1', x: { kind: 'free', value: 100 }, y: { kind: 'free', value: 0 } },
      ],
      segments: [
        { id: 's1', pieceId: 'pc1', kind: SegmentKind.Line, role: SegmentRole.Outline, pointIds: ['p1', 'p2'] },
      ],
      pieces: [
        {
          id: 'pc1',
          name: '열린 조각',
          outline: [{ segmentId: 's1', reversed: false }],
          placement: { x: 0, y: 0 },
        },
      ],
    };
    const evaluated = evaluatePatternDocument(brokenDoc);
    const pieceErrors = validateDocumentPiecesDoc(brokenDoc, evaluated);

    render(
      <Export
        document={brokenDoc}
        evaluated={evaluated}
        pieceErrors={pieceErrors}
        onClose={vi.fn()}
        onOpenPrintHelp={vi.fn()}
        onDownloadFile={vi.fn()}
      />,
    );

    const exportBtn = screen.getByRole('button', { name: '내보내기 실행' }) as HTMLButtonElement;
    expect(exportBtn.disabled).toBe(true);
    const alert = screen.getByRole('alert');
    expect(alert.textContent).toContain('0으로 나눌 수 없습니다');
    expect(alert.textContent).toContain('열린 외곽선 오류');
  });
});
