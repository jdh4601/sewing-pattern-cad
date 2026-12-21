import type { EvaluatedDocument, PatternDocument } from '../model/document';
import type { PdfExportOptions } from './coreAdapter';

let cachedFontBytes: Uint8Array | null | undefined;

async function loadPretendardFontBytes(): Promise<Uint8Array | undefined> {
  if (cachedFontBytes !== undefined) {
    return cachedFontBytes ?? undefined;
  }
  try {
    const mod = await import('pretendard/dist/public/static/Pretendard-Regular.otf?url');
    const url = mod.default;
    if (typeof fetch !== 'function' || !url || url.startsWith('data:text/')) {
      cachedFontBytes = null;
      return undefined;
    }
    const response = await fetch(url);
    if (!response.ok) {
      cachedFontBytes = null;
      return undefined;
    }
    const buffer = await response.arrayBuffer();
    if (buffer.byteLength < 1024) {
      cachedFontBytes = null;
      return undefined;
    }
    cachedFontBytes = new Uint8Array(buffer);
    return cachedFontBytes;
  } catch {
    cachedFontBytes = null;
    return undefined;
  }
}

export async function runLazyPdfExport(
  document: PatternDocument,
  evaluated: EvaluatedDocument,
  options: PdfExportOptions,
) {
  const [{ writeSinglePagePdf, writeTiledA4Pdf }, resolvedFontBytes] = await Promise.all([
    import('../core/pdf'),
    options.fontBytes ? Promise.resolve(options.fontBytes) : loadPretendardFontBytes(),
  ]);
  const coreOptions = {
    pieceIds: options.pieceIds,
    fontBytes: resolvedFontBytes,
  };
  return options.mode === 'single'
    ? writeSinglePagePdf(document, evaluated, coreOptions)
    : writeTiledA4Pdf(document, evaluated, coreOptions);
}
