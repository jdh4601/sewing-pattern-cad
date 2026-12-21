import { createSquareDocument } from '../model/samples';
import { evaluateDocument } from './evaluate';
import { buildPieceLoop } from './piece';
import { validatePiece } from './validate';

it('walks reversed steps and ignores open guides', () => {
  const doc = createSquareDocument();
  doc.segments.push({...doc.segments[0]!,id:'g',role:'guide'});
  doc.segments[0]!.pointIds.reverse();
  doc.pieces[0]!.outline[0]!.reversed = true;
  const loop = buildPieceLoop(doc,evaluateDocument(doc),'square');
  expect(loop.ok && loop.value).toEqual([{x:0,y:0},{x:100,y:0},{x:100,y:100},{x:0,y:100},{x:0,y:0}]);
  expect(validatePiece(doc,evaluateDocument(doc),'square').ok).toBe(true);
});

it('locates an internal break, closing gap and a crossing', () => {
  const doc = createSquareDocument();
  const check = () => validatePiece(doc,evaluateDocument(doc),'square');
  doc.pieces[0]!.outline[1]!.reversed = true;
  expect(check()).toMatchObject({error:{code:'open-outline',at:{x:100,y:0}}});
  doc.pieces[0]!.outline[1]!.reversed = false;
  const last = doc.pieces[0]!.outline.pop()!;
  expect(check()).toMatchObject({error:{code:'open-outline',at:{x:0,y:100}}});
  doc.pieces[0]!.outline.push(last);
  doc.points[2]!.x = {kind:'free',value:0};
  doc.points[3]!.x = {kind:'free',value:100};
  expect(check()).toMatchObject({error:{code:'self-intersection',at:{x:50,y:50}}});
});

it('rejects adjacent backtracking edges', () => {
  const doc = createSquareDocument();
  doc.points[2]!.x = {kind:'free',value:50};
  doc.points[2]!.y = {kind:'free',value:0};
  expect(validatePiece(doc,evaluateDocument(doc),'square')).toMatchObject({error:{code:'self-intersection'}});
});
