import { createSquareDocument } from '../model/samples';
import { evaluateDocument } from './evaluate';
import { movePoint, setAxisLock, setPointCoordinate } from './point';
import { findSnapTarget } from './snap';
import { validateDocumentPieces } from './validate';

it('sets a formula and toggles an individual lock without mutating history', () => {
  const doc = createSquareDocument();
  const changed = setPointCoordinate(doc,'p1','x',{kind:'formula',expression:'2',locked:false,offset:4});
  const locked = setAxisLock(changed,'p1','x',true);
  expect(movePoint(locked,'p1',{x:9,y:0})).toBe(locked);
  expect(setAxisLock(locked,'p1','x',false)).toEqual(changed);
  expect(doc.points[0]!.x.kind).toBe('free');
});

it('filters snap options, preferring a shared endpoint over a grid alignment', () => {
  const doc = createSquareDocument();
  const options = {radiusMm:4, gridStepMm:10, enableGrid:true, enableMidpoint:true, enableEndpoint:true};
  const cursor = {x:0,y:0};
  expect(findSnapTarget(doc,evaluateDocument(doc),cursor,options)).toMatchObject({targetPointId:'p1'});
  expect(findSnapTarget(doc,evaluateDocument(doc),cursor,{...options,excludePointId:'p1'})?.kind).toBe('grid');
  expect(findSnapTarget(doc,evaluateDocument(doc),cursor,{...options,pieceId:'other',enableGrid:false})).toBe(null);
});

it('attaches a piece id and location to each validation error', () => {
  const doc = createSquareDocument();
  doc.pieces[0]!.outline.pop();
  expect(validateDocumentPieces(doc,evaluateDocument(doc))).toMatchObject([{
    field:{kind:'piece',id:'square'},error:{code:'open-outline',at:{x:0,y:100}},
  }]);
});
