import { decodePDFRawStream, PDFArray, PDFDocument, PDFName, PDFNumber, PDFRawStream } from 'pdf-lib';
import type { PDFPage } from 'pdf-lib';
import type { CubicBezier, Vec2 } from '../../src/model/document';

type Matrix = readonly [number, number, number, number, number, number];

interface Line {
  from: Vec2;
  to: Vec2;
}

interface ClipWindow {
  min: Vec2;
  max: Vec2;
}

const identity: Matrix = [1, 0, 0, 1, 0, 0];

function apply([a, b, c, d, e, f]: Matrix, x: number, y: number): Vec2 {
  return { x: a * x + c * y + e, y: b * x + d * y + f };
}

function compose(matrix: Matrix, [a, b, c, d, e, f]: Matrix): Matrix {
  const origin = apply(matrix, e, f);
  const horizontal = apply(matrix, a, b);
  const vertical = apply(matrix, c, d);
  return [
    horizontal.x - matrix[4], horizontal.y - matrix[5],
    vertical.x - matrix[4], vertical.y - matrix[5],
    origin.x, origin.y,
  ];
}

function contentOf(page: PDFPage) {
  const contents = page.node.Contents();
  if (!contents) return '';
  const streams = contents instanceof PDFArray
    ? contents.asArray().map((_, index) => contents.lookup(index, PDFRawStream))
    : [contents];
  const decoder = new TextDecoder();
  return streams.map((stream) => {
    if (!(stream instanceof PDFRawStream)) throw new Error('Expected a decoded PDF stream object');
    return decoder.decode(decodePDFRawStream(stream).decode());
  }).join('\n');
}

function operand(values: readonly number[], fromEnd: number): number {
  const value = values.at(-fromEnd);
  if (value === undefined) throw new Error('PDF path operator is missing a numeric operand');
  return value;
}

class PathReader {
  readonly lines: Line[] = [];
  readonly curves: CubicBezier[] = [];
  readonly clips: ClipWindow[] = [];
  private path: Line[] = [];
  private cubics: CubicBezier[] = [];
  private readonly stack: Matrix[] = [];
  private matrix = identity;
  private start?: Vec2;
  private cursor?: Vec2;

  private position(values: readonly number[]): Vec2 {
    return apply(this.matrix, operand(values, 2), operand(values, 1));
  }

  private move(to: Vec2) {
    this.start = to;
    this.cursor = to;
  }

  private line(to: Vec2) {
    if (!this.cursor) throw new Error('PDF line starts without a current point');
    if (to.x !== this.cursor.x || to.y !== this.cursor.y) this.path.push({ from: this.cursor, to });
    this.cursor = to;
  }

  private cubic(values: readonly number[]) {
    const p0 = this.cursor;
    if (!p0) throw new Error('PDF cubic starts without a current point');
    const c1 = apply(this.matrix, operand(values, 6), operand(values, 5));
    const c2 = apply(this.matrix, operand(values, 4), operand(values, 3));
    const p3 = this.position(values);
    this.cubics.push({ p0, c1, c2, p3 });
    this.cursor = p3;
  }

  private rectangle(values: readonly number[]) {
    const x = operand(values, 4), y = operand(values, 3);
    const width = operand(values, 2), height = operand(values, 1);
    this.move(apply(this.matrix, x, y));
    for (const [px, py] of [[x + width, y], [x + width, y + height], [x, y + height], [x, y]] as const) {
      this.line(apply(this.matrix, px, py));
    }
  }

  private clip() {
    if (this.path.length !== 4) throw new Error('Expected a rectangular PDF clipping path');
    const xs = this.path.map(({ from }) => from.x);
    const ys = this.path.map(({ from }) => from.y);
    this.clips.push({
      min: { x: Math.min(...xs), y: Math.min(...ys) },
      max: { x: Math.max(...xs), y: Math.max(...ys) },
    });
  }

  private stroke(close: boolean) {
    if (close && this.start) this.line(this.start);
    this.lines.push(...this.path);
    this.curves.push(...this.cubics);
    this.clear();
  }

  private clear() {
    this.path = [];
    this.cubics = [];
    this.start = undefined;
    this.cursor = undefined;
  }

  command(operator: string, values: readonly number[]) {
    switch (operator) {
      case 'q': this.stack.push(this.matrix); break;
      case 'Q': this.matrix = this.stack.pop() ?? identity; break;
      case 'cm':
        this.matrix = compose(this.matrix, [
          operand(values, 6), operand(values, 5), operand(values, 4),
          operand(values, 3), operand(values, 2), operand(values, 1),
        ]);
        break;
      case 'm': this.move(this.position(values)); break;
      case 'l': this.line(this.position(values)); break;
      case 'c': this.cubic(values); break;
      case 'v': case 'y': this.cursor = this.position(values); break;
      case 're': this.rectangle(values); break;
      case 'W': case 'W*': this.clip(); break;
      case 'h': if (this.start) this.line(this.start); break;
      case 's': case 'b': case 'b*': this.stroke(true); break;
      case 'S': case 'B': case 'B*': this.stroke(false); break;
      case 'f': case 'F': case 'f*': case 'n': this.clear(); break;
    }
  }
}

/** Read stroked paths and rectangular clips in physical PDF points. */
export async function readPdfGeometry(bytes: Uint8Array) {
  const document = await PDFDocument.load(bytes, { updateMetadata: false });
  return document.getPages().map((page) => {
    const userUnit = page.node.lookupMaybe(PDFName.of('UserUnit'), PDFNumber)?.asNumber() ?? 1;
    const reader = new PathReader();
    let values: number[] = [];
    const tokens = contentOf(page).match(/%[^\r\n]*|<[^<>]*>|\((?:\\.|[^)])*\)|\/[^\s[\]<>]+|[^\s[\]<>]+/g) ?? [];
    for (const token of tokens) {
      if (/^[<(/%]/.test(token)) continue;
      if (/^[+-]?(?:\d+\.?\d*|\.\d+)$/.test(token)) values.push(Number(token));
      else {
        reader.command(token, values);
        values = [];
      }
    }
    const { width, height } = page.getSize();
    const scale = ({ x, y }: Vec2) => ({ x: x * userUnit, y: y * userUnit });
    return {
      width: width * userUnit,
      height: height * userUnit,
      lines: reader.lines.map(({ from, to }) => ({ from: scale(from), to: scale(to) })),
      curves: reader.curves.map(({ p0, c1, c2, p3 }) => ({
        p0: scale(p0), c1: scale(c1), c2: scale(c2), p3: scale(p3),
      })),
      clips: reader.clips.map(({ min, max }) => ({ min: scale(min), max: scale(max) })),
    };
  });
}
