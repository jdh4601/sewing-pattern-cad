import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { createSquareDocument } from '../model/samples';
import { evaluatePatternDocument } from '../ui/coreAdapter';
import { Download } from './Download';

describe('Task 06: Single-piece DXF Download', () => {
  it('downloads_dxfForCurrentPiece_withCheckLinesAndInsUnits4', () => {
    const doc = createSquareDocument();
    const evaluated = evaluatePatternDocument(doc);
    const onDownloadFile = vi.fn();

    render(
      <Download
        document={doc}
        evaluated={evaluated}
        activePieceId="square"
        onDownloadFile={onDownloadFile}
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: '현재 조각 DXF 내려받기' }));

    expect(onDownloadFile).toHaveBeenCalledTimes(1);
    const [filename, content, mimeType] = onDownloadFile.mock.calls[0] as [string, string, string];
    expect(filename).toBe('사각형.dxf');
    expect(mimeType).toBe('application/dxf');
    expect(content).toContain('$INSUNITS');
    expect(content).toContain('CHECK_100MM');
    expect(content).toContain('POLYLINE');
  });

  it('blocks_download_whenFormulaErrorsExist', () => {
    const doc = {
      ...createSquareDocument(),
      variables: [{ id: 'v1', name: '오류변수', expression: '10 / 0' }],
    };
    const evaluated = evaluatePatternDocument(doc);
    const onDownloadFile = vi.fn();

    render(
      <Download
        document={doc}
        evaluated={evaluated}
        activePieceId="square"
        onDownloadFile={onDownloadFile}
      />,
    );

    const btn = screen.getByRole('button', { name: '현재 조각 DXF 내려받기' });
    expect((btn as HTMLButtonElement).disabled).toBe(true);
    expect(onDownloadFile).not.toHaveBeenCalled();
  });
});
