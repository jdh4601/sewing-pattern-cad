import { createSquareDocument } from '../model/samples';
import { compareSegments, segmentLength } from './compare';
import { evaluateDocument } from './evaluate';
import { movePoint } from './point';

it('compares local lengths after editing one side', () => {
  const doc = movePoint(createSquareDocument(),'p1',{x:0,y:5});
  const result = compareSegments(doc,evaluateDocument(doc),'s1','s3');
  if (!result.ok) throw Error(result.error.message);
  expect(result.value.first).toBeCloseTo(Math.sqrt(10025),6);
  expect(result.value.second).toBe(100);
  expect(result.value.difference).toBeCloseTo(Math.sqrt(10025)-100,6);
  expect(compareSegments(doc,evaluateDocument(doc),'s1','s1')).toMatchObject({value:{difference:0}});
});

it('measures a spline through all points and reports missing ids', () => {
  const doc = createSquareDocument();
  doc.segments[0]!.kind = 'spline';
  doc.segments[0]!.pointIds.push('p3');
  const length = segmentLength(doc,evaluateDocument(doc),'s1');
  expect(length.ok && length.value>200).toBe(true);
  expect(segmentLength(doc,evaluateDocument(doc),'absent').ok).toBe(false);
});
