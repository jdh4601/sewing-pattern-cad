import { useRef } from 'react';

import type { PatternDocument } from '../model/document';
import { parseDocumentDoc, serializeDocumentDoc } from '../ui/coreAdapter';
import type { DownloadFileFn } from '../ui/downloadHelper';
import { triggerBrowserDownload } from '../ui/downloadHelper';
import { SaveStatus } from '../ui/state/types';

interface FileMenuProps {
  document: PatternDocument;
  saveStatus: SaveStatus;
  onLoadDocument: (document: PatternDocument) => void;
  onSaveSuccess: (filename: string) => void;
  onError: (message: string) => void;
  onDownloadFile?: DownloadFileFn;
}

interface WritableLike {
  write: (data: string) => Promise<void>;
  close: () => Promise<void>;
}

interface FileHandleLike {
  name?: string;
  getFile: () => Promise<File>;
  createWritable: () => Promise<WritableLike>;
}

interface WindowWithFsApi extends Window {
  showOpenFilePicker?: (options?: unknown) => Promise<FileHandleLike[]>;
  showSaveFilePicker?: (options?: unknown) => Promise<FileHandleLike>;
}

function makeFilename(title: string): string {
  const safe = title.trim().replace(/[\\/:*?"<>|]+/g, '_') || 'pattern';
  return safe.endsWith('.pattern.json') ? safe : `${safe}.pattern.json`;
}

export function FileMenu({
  document,
  saveStatus,
  onLoadDocument,
  onSaveSuccess,
  onError,
  onDownloadFile = triggerBrowserDownload,
}: FileMenuProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const saveHandleRef = useRef<FileHandleLike | null>(null);

  const loadFromText = (raw: string) => {
    const parsed = parseDocumentDoc(raw);
    if (!parsed.ok) {
      onError(parsed.error.message);
      return;
    }
    onLoadDocument(parsed.value);
  };

  const handleOpenClick = async () => {
    const win = window as WindowWithFsApi;
    if (typeof win.showOpenFilePicker === 'function') {
      try {
        const [handle] = await win.showOpenFilePicker({
          multiple: false,
          types: [
            {
              description: 'sewing-pattern-cad 편집 원본',
              accept: { 'application/json': ['.pattern.json', '.json'] },
            },
          ],
        });
        if (!handle) return;
        const file = await handle.getFile();
        saveHandleRef.current = handle;
        loadFromText(await file.text());
        return;
      } catch (err: unknown) {
        if (err instanceof DOMException && err.name === 'AbortError') return;
      }
    }
    fileInputRef.current?.click();
  };

  const handleInputChange = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    try {
      const text = typeof file.text === 'function' ? await file.text() : await new Response(file).text();
      saveHandleRef.current = null;
      loadFromText(text);
    } catch {
      onError('파일을 읽는 중 오류가 발생했습니다. 현재 작업은 유지됩니다.');
    }
  };

  const handleSave = async (forceSaveAs = false) => {
    const content = serializeDocumentDoc(document);
    const suggestedName = makeFilename(document.meta.title);
    const win = window as WindowWithFsApi;

    try {
      if (typeof win.showSaveFilePicker === 'function') {
        const handle =
          !forceSaveAs && saveHandleRef.current
            ? saveHandleRef.current
            : await win.showSaveFilePicker({
                suggestedName,
                types: [
                  {
                    description: 'sewing-pattern-cad 편집 원본',
                    accept: { 'application/json': ['.pattern.json'] },
                  },
                ],
              });
        const writable = await handle.createWritable();
        await writable.write(content);
        await writable.close();
        saveHandleRef.current = handle;
        onSaveSuccess(handle.name ?? suggestedName);
        return;
      }
      onDownloadFile(suggestedName, content, 'application/json');
      onSaveSuccess(suggestedName);
    } catch (err: unknown) {
      if (err instanceof DOMException && err.name === 'AbortError') return;
      onError('파일 저장에 실패했습니다. 현재 작업과 마지막 정상본은 유지됩니다.');
    }
  };

  const statusText =
    saveStatus === SaveStatus.Saved
      ? '파일 저장됨'
      : saveStatus === SaveStatus.Error
        ? '저장 실패'
        : '미저장 변경 있음';

  return (
    <div className="file-menu" role="group" aria-label="파일 열기 및 저장">
      <input
        ref={fileInputRef}
        type="file"
        accept=".pattern.json,application/json"
        aria-label="패턴 파일 열기 선택"
        className="sr-only"
        onChange={handleInputChange}
      />
      <button type="button" className="btn" aria-label="파일 열기" onClick={handleOpenClick}>
        열기
      </button>
      <button type="button" className="btn" aria-label="파일 저장" onClick={() => handleSave(false)}>
        저장
      </button>
      <span
        className={`badge ${saveStatus === SaveStatus.Error ? 'badge-error' : saveStatus === SaveStatus.Saved ? 'badge-ok' : ''}`}
        aria-label="파일 저장 상태"
      >
        {statusText}
      </span>
    </div>
  );
}
