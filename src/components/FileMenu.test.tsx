import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { parseDocumentDoc, serializeDocumentDoc } from '../ui/coreAdapter';
import { createSkirtPracticeDocument } from '../ui/fixtures/skirtFixture';
import { SaveStatus } from '../ui/state/types';
import { FileMenu } from './FileMenu';

describe('Task 13: FileMenu open/save .pattern.json and schema validation', () => {
  it('roundTrips_document_withFormulasOffsetsAndVersion_andRejectsUnknownVersion', () => {
    const doc = createSkirtPracticeDocument();
    const json = serializeDocumentDoc(doc);
    const parsed = parseDocumentDoc(json);
    expect(parsed.ok).toBe(true);
    if (parsed.ok) {
      expect(parsed.value.version).toBe(1);
      expect(parsed.value.variables[0]?.expression).toBe('(엉덩이둘레 + 전체여유량) / 4');
    }

    const futureVersion = json.replace('"version": 1', '"version": 99');
    const rejected = parseDocumentDoc(futureVersion);
    expect(rejected.ok).toBe(false);
    if (!rejected.ok) {
      expect(rejected.error.message).toContain('버전');
    }

    const broken = parseDocumentDoc('{ broken json');
    expect(broken.ok).toBe(false);
  });

  it('fallsBackToDownload_whenFileSystemAccessApiUnavailable', async () => {
    const doc = createSkirtPracticeDocument();
    const onDownloadFile = vi.fn();
    const onSaveSuccess = vi.fn();

    render(
      <FileMenu
        document={doc}
        saveStatus={SaveStatus.Unsaved}
        onLoadDocument={vi.fn()}
        onSaveSuccess={onSaveSuccess}
        onError={vi.fn()}
        onDownloadFile={onDownloadFile}
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: '파일 저장' }));
    await waitFor(() => expect(onDownloadFile).toHaveBeenCalledTimes(1));
    const [filename, content, mime] = onDownloadFile.mock.calls[0] as [string, string, string];
    expect(filename.endsWith('.pattern.json')).toBe(true);
    expect(mime).toBe('application/json');
    expect(content).toContain('"format": "sewing-pattern-cad"');
    expect(onSaveSuccess).toHaveBeenCalledTimes(1);
  });

  it('preserves_currentDocument_andReportsError_whenInvalidFileOpened', async () => {
    const doc = createSkirtPracticeDocument();
    const onLoadDocument = vi.fn();
    const onError = vi.fn();

    render(
      <FileMenu
        document={doc}
        saveStatus={SaveStatus.Saved}
        onLoadDocument={onLoadDocument}
        onSaveSuccess={vi.fn()}
        onError={onError}
      />,
    );

    const fileInput = screen.getByLabelText('패턴 파일 열기 선택') as HTMLInputElement;
    const badFile = new File(['{"format":"sewing-pattern-cad","version":99}'], 'bad.pattern.json', {
      type: 'application/json',
    });
    fireEvent.change(fileInput, { target: { files: [badFile] } });

    await waitFor(() => expect(onError).toHaveBeenCalledTimes(1));
    expect(onLoadDocument).not.toHaveBeenCalled();
  });
});
