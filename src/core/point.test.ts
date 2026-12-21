import { createSquareDocument } from '../model/samples';
import { evaluateDocument } from './evaluate';
import { movePoint, resetOffset } from './point';

it('moves a shared formula point, resizes and resets without changing the source', () => {
  const doc = createSquareDocument();
  doc.dimensions = [{id:'hip',name:'둘레',value:960}];
  const original = {kind:'formula',expression:'(둘레+80)/4',offset:0,locked:false} as const;
  doc.points[0]!.x = original;
  const width = (d: typeof doc) => evaluateDocument(d).points.get('p1')?.x.value;
  expect(width(doc)).toBe(260);
  const moved = movePoint(doc,'p1',{x:5,y:3});
  expect(width(moved)).toBe(265);
  expect(moved.points[0]?.y).toEqual({kind:'free',value:3});
  expect(moved.segments).toBe(doc.segments);
  const resized = {...moved,dimensions:[{id:'hip',name:'둘레',value:1000}]};
  expect(width(resized)).toBe(275);
  expect(resized.points[0]?.x).toEqual({...original,offset:5});
  expect(width(resetOffset(resized,'p1','x'))).toBe(270);
  expect(width(doc)).toBe(260);
});

it('honours axis locks during drag', () => {
  const doc = createSquareDocument();
  doc.points[0]!.y = {kind:'formula',expression:'10',offset:3,locked:true};
  expect(movePoint(doc,'p1',{x:1,y:8}).points[0]?.y).toEqual(doc.points[0]?.y);
});
