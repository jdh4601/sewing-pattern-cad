import { bezierPoint, interpolateSpline } from './spline';

it('interpolates uneven chords and keeps chord-scaled derivatives continuous', () => {
  const points = [{x:0,y:0},{x:3,y:4},{x:103,y:4},{x:103,y:14}];
  const result = interpolateSpline(points);
  if (!result.ok) throw Error(result.error.message);
  const curves = result.value;
  expect(curves.length).toBe(3);
  curves.forEach((curve,i) => {
    expect(bezierPoint(curve,0)).toEqual(points[i]);
    expect(bezierPoint(curve,1)).toEqual(points[i+1]);
  });
  const a = curves[0]!, b = curves[1]!;
  for (const key of ['x','y'] as const) {
    expect((a.p3[key]-a.c2[key])/5).toBeCloseTo((b.c1[key]-b.p0[key])/100,9);
    expect((a.p3[key]-2*a.c2[key]+a.c1[key])/25)
      .toBeCloseTo((b.c2[key]-2*b.c1[key]+b.p0[key])/10000,9);
  }
});

it('preserves symmetry and the two-point straight line', () => {
  const a = {x:0,y:0}, b = {x:100,y:0};
  const result = interpolateSpline([a,{x:50,y:50},b]);
  if (!result.ok) throw Error(result.error.message);
  const [left,right] = result.value;
  expect(left!.c2.y).toBeCloseTo(50);
  expect(left!.c2.x + right!.c1.x).toBeCloseTo(100);
  const line = interpolateSpline([a,b]);
  expect(line.ok && bezierPoint(line.value[0]!, .25).x).toBeCloseTo(25);
  expect(interpolateSpline([a,b,b])).toMatchObject({error:{code:'duplicate-point',at:b}});
  expect(interpolateSpline([a]).ok).toBe(false);
});
