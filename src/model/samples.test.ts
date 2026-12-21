import { createSquareDocument } from './samples';

describe('createSquareDocument', () => {
  it('creates_square_withFourSharedCorners_forms100mmLoop', () => {
    const document = createSquareDocument();
    const xs = document.points.map((point) => (point.x.kind === 'free' ? point.x.value : NaN));
    const ys = document.points.map((point) => (point.y.kind === 'free' ? point.y.value : NaN));

    expect(Math.max(...xs) - Math.min(...xs)).toBe(100);
    expect(Math.max(...ys) - Math.min(...ys)).toBe(100);
    const ends = document.segments.map((segment) => segment.pointIds.join('>'));
    expect(ends).toEqual(['p1>p2', 'p2>p3', 'p3>p4', 'p4>p1']);
  });
});
