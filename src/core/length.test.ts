import { curveLength } from './length';
import { flattenCurves } from './flatten';
import { bezierPoint } from './spline';

const arch = {p0:{x:0,y:0}, c1:{x:0,y:100}, c2:{x:100,y:100}, p3:{x:100,y:0}};

it('measures a 200 mm arch and a reversing cubic with coincident ends', () => {
  expect(curveLength([arch])).toBeCloseTo(200,4);
  const loop = {...arch,c2:{x:0,y:-100},p3:arch.p0};
  expect(curveLength([loop])).toBeCloseTo(200/Math.sqrt(3),3);
  expect(curveLength([])).toBe(0);
  expect(flattenCurves([loop]).length > 3).toBe(true);
});

it('bounds the deviation at dense samples and preserves endpoints', () => {
  const flat = flattenCurves([arch],.1);
  expect(flat[0]).toEqual(arch.p0);
  expect(flat.at(-1)).toEqual(arch.p3);
  for (let i=0;i<=1000;i++) {
    const p = bezierPoint(arch,i/1000);
    const j = flat.findIndex((q,k) => k>0 && q.x>=p.x);
    const a = flat[j-1]!, b = flat[j]!;
    const cross = (p.x-a.x)*(b.y-a.y)-(p.y-a.y)*(b.x-a.x);
    expect(Math.abs(cross)/Math.hypot(b.x-a.x,b.y-a.y)).toBeLessThanOrEqual(.1);
  }
});

// x(t) = 500t² - 10t turns at t=.01, before the first quadrature sample.
it('counts short reversals beside endpoints within the requested length tolerance', () => {
  const curve = {p0:{x:0,y:0},c1:{x:-10/3,y:0},c2:{x:160,y:0},p3:{x:490,y:0}};
  expect(curveLength([curve])).toBeCloseTo(490.1,3);
});
