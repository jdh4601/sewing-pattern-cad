import { lineTo, moveTo, setLineWidth, stroke, type PDFPage, type PDFFont } from 'pdf-lib';
import type { Vec2 } from '../model/document';

// Original single-stroke lettering for offline drawings without a supplied font.
// Each pair gives x,y on an 8-unit grid. Spaces separate pen strokes.
const shapes: Record<string, string> = {
  ㄱ: '008088', ㄴ: '000888', ㄷ: '80000888', ㄹ: '008084040888',
  ㅁ: '0080880800', ㅂ: '00088880 0484', ㅅ: '40433208 4388',
  ㅇ: '206082866828060220', ㅈ: '0080 404208 4288', ㅊ: '2060 0282 424408 4488',
  ㅋ: '008088 0484', ㅌ: '80000888 0484', ㅍ: '0080 0888 2028 6068',
  ㅎ: '2060 0282 246475776828171524',
  ㅏ: '2028 2484', ㅑ: '2028 2282 2686', ㅓ: '6068 0464', ㅕ: '6068 0262 0666',
  ㅣ: '4048', ㅐ: '0008 0464 6068', ㅒ: '0008 0262 0666 6068',
  ㅔ: '3038 0434 8088', ㅖ: '3038 0232 0636 8088',
  ㅗ: '0686 4046', ㅛ: '0686 2026 6066', ㅜ: '0282 4248', ㅠ: '0282 2228 6268', ㅡ: '0484',
};
const initial = 'ㄱ ㄱㄱ ㄴ ㄷ ㄷㄷ ㄹ ㅁ ㅂ ㅂㅂ ㅅ ㅅㅅ ㅇ ㅈ ㅈㅈ ㅊ ㅋ ㅌ ㅍ ㅎ'.split(' ');
const medial = 'ㅏ ㅐ ㅑ ㅒ ㅓ ㅔ ㅕ ㅖ ㅗ ㅗㅏ ㅗㅐ ㅗㅣ ㅛ ㅜ ㅜㅓ ㅜㅔ ㅜㅣ ㅠ ㅡ ㅡㅣ ㅣ'.split(' ');
const final = ' ㄱ ㄱㄱ ㄱㅅ ㄴ ㄴㅈ ㄴㅎ ㄷ ㄹ ㄹㄱ ㄹㅁ ㄹㅂ ㄹㅅ ㄹㅌ ㄹㅍ ㄹㅎ ㅁ ㅂ ㅂㅅ ㅅ ㅅㅅ ㅇ ㅈ ㅊ ㅋ ㅌ ㅍ ㅎ'.split(' ');

function component(chars: string, x: number, y: number, width: number, height: number): Vec2[][] {
  const w = chars.length === 2 ? width * 0.43 : width;
  return [...chars].flatMap((char, index) => {
    const left = x + index * (width - w);
    return shapes[char]!.split(' ').map(path => {
      const points: Vec2[] = [];
      for (let i = 0; i < path.length; i += 2) {
        points.push({ x: left + w * Number(path[i]) / 8, y: y + height * Number(path[i + 1]) / 8 });
      }
      return points;
    });
  });
}

export function hangulStrokes(char: string): Vec2[][] {
  const code = char.charCodeAt(0) - 0xac00;
  if (!(code >= 0 && code < 11172)) return [];
  const lead = initial[Math.floor(code / 588)]!;
  const vowel = medial[Math.floor(code / 28) % 21]!;
  const tail = final[code % 28]!;
  const bottom = 'ㅗㅛㅜㅠㅡ'.includes(vowel[0]!);
  const right = !bottom || vowel.length > 1;
  const w = right ? 0.54 : 0.94, h = tail ? 0.62 : 1;
  const strokes = component(lead, 0.02, 0.03, w, h * (bottom ? 0.49 : 0.82));
  if (bottom) strokes.push(...component(vowel[0]!, 0, h * 0.65, w, h * 0.32));
  if (right) strokes.push(...component(vowel.at(-1)!, 0.66, 0, 0.34, h));
  if (tail) strokes.push(...component(tail, 0.1, 0.73, 0.76, 0.27));
  return strokes;
}

export interface Lettering {
  font: PDFFont;
  custom: boolean;
}

/** Render at a PDF baseline. Fit long names inside the available width. */
export function label(
  page: PDFPage, lettering: Lettering, text: string, x: number, y: number, maxWidth: number,
) {
  const { font, custom } = lettering;
  const cleaned = text.normalize('NFC').replace(/\s+/g, ' ');
  if (custom) {
    const size = Math.min(11, maxWidth / font.widthOfTextAtSize(cleaned, 1));
    page.drawText(cleaned, { x, y, size, font });
    return;
  }
  const chars = [...cleaned];
  const glyphs = chars.map(char => hangulStrokes(char));
  const advances = chars.map((char, i) => glyphs[i]!.length ? 1.13 : font.widthOfTextAtSize(char, 1));
  const size = Math.min(11, maxWidth / advances.reduce((sum, a) => sum + a, 0));
  page.pushOperators(setLineWidth(size * 0.052));
  for (const [i, char] of chars.entries()) {
    const glyph = glyphs[i]!;
    if (!glyph.length) page.drawText(char, { x, y, size, font });
    for (const path of glyph) {
      page.pushOperators(...path.map((p, j) => (j ? lineTo : moveTo)(x + p.x * size, y + (1 - p.y) * size)), stroke());
    }
    x += size * advances[i]!;
  }
}
