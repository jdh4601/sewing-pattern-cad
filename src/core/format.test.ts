import { createSquareDocument } from '../model/samples';
import { serializeDocument } from './format';
import { parseDocument } from './import';

it('serializes deterministically and accepts repairable open outlines', () => {
  const doc = createSquareDocument();
  doc.pieces[0]!.outline.pop();
  const {meta, ...rest} = doc;
  const text = serializeDocument(doc);
  expect(serializeDocument({meta,...rest})).toBe(text);
  expect(parseDocument(text)).toEqual({ok:true,value:doc});
});

it('refuses unknown versions, malformed records, invalid names, broken references and formulas', () => {
  const doc = createSquareDocument();
  const parse = (value:unknown) => parseDocument(JSON.stringify(value));
  expect(parse({...doc,version:3})).toMatchObject({ok:false,error:{code:'unsupported-version'}});
  expect(parseDocument('[]').ok).toBe(false);
  expect(parseDocument('{').ok).toBe(false);
  const p = doc.points[0]!, s = doc.segments[0]!, piece = doc.pieces[0]!;
  const d = {id:'d',name:'폭',value:10};
  const broken = [
    {points:[...doc.points,p]}, {points:[{...p,label:1},...doc.points.slice(1)]},
    {points:doc.points.slice(1)}, {segments:[{...s,pointIds:['p1']},...doc.segments.slice(1)]},
    {pieces:[{...piece,centerlineSegmentId:'missing'}]}, {dimensions:[{...d,name:'3x'}]},
    {dimensions:[d,{...d,id:'d2'}]}, {variables:[{id:'v',name:'폭',expression:'1/0'}]},
    {segments:doc.segments.slice(1)}, {points:[null]}, {pieces:[{...piece,outline:[{}]}]},
  ];
  for (const patch of broken) expect(parse({...doc,...patch}).ok).toBe(false);
});
