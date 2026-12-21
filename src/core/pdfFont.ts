import fontkit from '@pdf-lib/fontkit';
import type { PDFDocument } from 'pdf-lib';

// Pretendard Regular 1.3.9 has one CID dictionary. @pdf-lib/fontkit 1.1.1
// understands FontMatrix in the top dictionary only. Match that exact single
// dictionary layout before moving its scale to the parsed top dictionary.
const index = [0, 1, 1, 1, 30]; // one entry, one-byte offsets [1, 30)
const fontName = [248, 32, 12, 38];
const scaleAndZeros = [30, 160, 0, 72, 130, 143, 139, 139]; // .00048828 0 0
const matrix = [...scaleAndZeros, ...scaleAndZeros, 12, 7];
const dictionary = [...index, ...fontName, ...matrix, 177, 29]; // ends at the Private offset

function relocateMatrix(bytes: Uint8Array) {
  // Look for the CFF FDArray operator (12,36) and its 32-bit table-relative offset.
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const tables = view.getUint16(4);
  for (let i = 0; i < tables; i++) {
    const entry = 12 + i * 16;
    if (view.getUint32(entry) !== 0x43464620) continue; // "CFF "
    const start = view.getUint32(entry + 8);
    const end = Math.min(start + 128, bytes.length - 1);
    for (let pos = start + 5; pos < end; pos++) {
      if (bytes[pos] !== 12 || bytes[pos + 1] !== 36 || bytes[pos - 5] !== 29) continue;
      const fd = start + view.getUint32(pos - 4);
      if (!dictionary.every((value, j) => bytes[fd + j] === value)) continue;
      const data = fd + index.length;
      const privateStart = data + fontName.length + matrix.length;
      const lastOffset = data - 1;
      const dataEnd = data + bytes[lastOffset]! - 1;
      if (dataEnd > bytes.length || bytes[dataEnd - 1] !== 18) continue;
      // Close the gap inside the INDEX only. Absolute offsets stay unchanged.
      const copy = new Uint8Array(bytes);
      copy.copyWithin(data + fontName.length, privateStart, dataEnd);
      copy[lastOffset] = bytes[lastOffset]! - matrix.length;
      return copy;
    }
  }
  return bytes;
}

function loadFont(bytes: Uint8Array) {
  let font = fontkit.create(bytes);
  const regular = font.postscriptName === 'Pretendard-Regular' && font.unitsPerEm === 2048;
  const normalized = regular ? relocateMatrix(bytes) : bytes;
  if (normalized !== bytes) font = fontkit.create(normalized);
  if (!('CFF ' in font)) return font;
  const cff = font['CFF '];
  if (!cff || typeof cff !== 'object' || !('topDict' in cff) || !('offSize' in cff) ||
      !cff.topDict || typeof cff.topDict !== 'object') {
    throw Error('CFF 글꼴을 읽을 수 없습니다.');
  }
  if (normalized !== bytes) {
    const scale = 1 / font.unitsPerEm;
    Object.assign(cff.topDict, { FontMatrix: [scale, 0, 0, scale, 0, 0] });
  }
  // This fontkit release serializes cff.length (the name length) as
  // the subset header's offset width. A CFF offset must occupy 1–4 bytes.
  Object.assign(cff, { length: cff.offSize });
  return font;
}

export async function embedSubset(pdf: PDFDocument, bytes: Uint8Array) {
  const font = loadFont(bytes);
  pdf.registerFontkit({ create: () => font });
  // One subset per document. The six-letter prefix identifies it to PDF readers.
  const customName = font.postscriptName ? 'SUBSET+' + font.postscriptName : undefined;
  return pdf.embedFont(bytes, { subset: true, customName });
}
