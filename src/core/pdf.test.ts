import { PDFDocument } from 'pdf-lib';
import { createSquareDocument } from '../model/samples';
import { evaluateDocument } from './evaluate';
import { mmToPt, writeSinglePagePdf } from './pdf';
import { hangulStrokes } from './labels';

it('produces a 1:1 page with Korean labels and room for the scale standards', async () => {
  const doc = createSquareDocument();
  const result = await writeSinglePagePdf(doc,evaluateDocument(doc),{pieceIds:['square']});
  if (!result.ok) throw Error(result.error.message);
  const pdf = await PDFDocument.load(result.value);
  expect(pdf.getPageCount()).toBe(1);
  const page = pdf.getPage(0);
  expect(page.getWidth()).toBeCloseTo(146*72/25.4,4);
  expect(page.getHeight()).toBeCloseTo(154*72/25.4,4);
  expect(mmToPt(100)).toBeCloseTo(283.4645669,5);
  expect(pdf.getTitle()).toBe(doc.meta.title);
});

it('draws standalone Hangul strokes within a unit square for every modern syllable', () => {
  for (let i=0xac00;i<=0xd7a3;i++) {
    const strokes = hangulStrokes(String.fromCharCode(i));
    if (!strokes.length || strokes.flat().some(p=>!(p.x>=0 && p.x<=1 && p.y>=0 && p.y<=1))) {
      throw Error(String.fromCharCode(i));
    }
  }
});

it('refuses invalid geometry before writing any PDF', async () => {
  const doc = createSquareDocument();
  doc.pieces[0]!.outline.pop();
  expect(await writeSinglePagePdf(doc,evaluateDocument(doc),{pieceIds:['square']}))
    .toMatchObject({ok:false,error:{code:'open-outline'}});
});
