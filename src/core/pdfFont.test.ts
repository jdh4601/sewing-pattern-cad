import { readFileSync } from 'node:fs';
import { decodePDFRawStream, PDFDict, PDFDocument, PDFName, PDFRawStream } from 'pdf-lib';
import skirt from '../../fixtures/skirt.pattern.json';
import { evaluateDocument } from './evaluate';
import { loadDocument } from './import';
import { writeSinglePagePdf, writeTiledA4Pdf } from './pdf';

const original = readFileSync('node_modules/pretendard/dist/public/static/Pretendard-Regular.otf');

function practiceSkirt() {
  const file = loadDocument(skirt);
  if (!file.ok) throw Error(file.error.message);
  return file.value;
}

function embeddedFonts(pdf: PDFDocument) {
  return pdf.context.enumerateIndirectObjects().flatMap(([, object]) => {
    if (!(object instanceof PDFDict) || object.get(PDFName.of('Type')) !== PDFName.of('FontDescriptor')) return [];
    const stream = object.lookup(PDFName.of('FontFile3'));
    if (!(stream instanceof PDFRawStream)) return [];
    const name = object.lookup(PDFName.of('FontName'), PDFName).decodeText();
    const data = decodePDFRawStream(stream).decode();
    return [{ name, size: data.byteLength, offSize: data[3] }];
  });
}

for (const writer of [writeSinglePagePdf, writeTiledA4Pdf]) {
  it(writer.name + ' embeds one Pretendard subset and keeps the skirt under 1 MB', async () => {
    const doc = practiceSkirt();
    const fontBytes = new Uint8Array(original);
    const options = { pieceIds: doc.pieces.map(p => p.id), fontBytes };
    const result = await writer(doc, evaluateDocument(doc), options);
    if (!result.ok) throw Error(result.error.message);
    expect(result.value.byteLength).toBeLessThan(1_000_000);
    const pdf = await PDFDocument.load(result.value);
    const fonts = embeddedFonts(pdf);
    expect(fonts.length).toBe(1);
    const [subset] = fonts;
    expect(subset!.name).toMatch(/^[A-Z]{6}\+Pretendard-Regular$/);
    expect(subset!.size).toBeGreaterThan(0);
    expect(subset!.size).toBeLessThan(fontBytes.byteLength);
    // Invalid CFF offset widths can leave selectable text but no visible glyphs.
    expect([1, 2, 3, 4]).toContain(subset!.offSize);
    expect(fontBytes.every((byte, i) => byte === original[i])).toBe(true);
  });

  it(writer.name + ' reports a font error instead of silently switching to vectors', async () => {
    const doc = practiceSkirt();
    const options = { pieceIds: ['front'], fontBytes: new Uint8Array([1, 2, 3]) };
    expect(await writer(doc, evaluateDocument(doc), options)).toMatchObject({
      ok: false, error: { code: 'font-error' },
    });
  });
}
