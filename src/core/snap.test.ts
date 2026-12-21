import { createSquareDocument } from '../model/samples';
import { evaluateDocument } from './evaluate';
import { snapCandidates } from './snap';

it('orders nearby sheet-space targets by mm distance and prefers endpoints on ties', () => {
  const doc = createSquareDocument();
  doc.pieces[0]!.placement = {x:10,y:20};
  const snap = (x:number,y:number) => snapCandidates(doc,evaluateDocument(doc),{x,y},5,10);
  expect(snap(13,24).map(c => c.kind)).toEqual(['endpoint','grid']);
  expect(snap(13,24)[0]).toMatchObject({pointId:'p1',distanceMm:5,point:{x:10,y:20}});
  expect(snap(60,21)[0]).toMatchObject({kind:'midpoint',segmentId:'s1',distanceMm:1});
  expect(snap(16,26)).toEqual([]);
  expect(snap(-9,-9)[0]?.point).toEqual({x:-10,y:-10});
});

it('uses half arc length for a curved segment', () => {
  const doc = createSquareDocument();
  doc.segments = [{...doc.segments[0]!,kind:'spline',pointIds:['p1','p2','p3']}];
  const candidates = snapCandidates(doc,evaluateDocument(doc),{x:100,y:0},.01,0);
  expect(candidates.map(c => c.kind)).toEqual(['endpoint','midpoint']);
});
