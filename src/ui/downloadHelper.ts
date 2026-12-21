export type DownloadFileFn = (
  filename: string,
  content: string | Uint8Array,
  mimeType: string,
) => void;

export const triggerBrowserDownload: DownloadFileFn = (filename, content, mimeType) => {
  const part: BlobPart =
    typeof content === 'string'
      ? content
      : new Uint8Array(content.buffer as ArrayBuffer, content.byteOffset, content.byteLength);
  const blob = new Blob([part], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  URL.revokeObjectURL(url);
};
