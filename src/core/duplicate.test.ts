import { createSquareDocument } from '../model/samples';
import { duplicateDocument } from './duplicate';
import { loadDocument } from './import';
import { formatLength, parseLength } from './units';
import { evaluateDocument } from './evaluate';
import { validatePiece } from './validate';

it('round trips mm and cm display without changing model units', () => {
  expect(formatLength(265,'cm')).toBe('26.5');
  expect(parseLength(' 26.5 ','cm')).toEqual({ok:true,value:265});
  expect(parseLength('-.5','mm')).toEqual({ok:true,value:-.5});
  for (const text of ['','12cm','Infinity','0x11']) expect(parseLength(text,'mm').ok).toBe(false);
});

it('loads a versioned drawing, then remaps every reference while preserving formula names', () => {
  const doc = createSquareDocument();
  doc.dimensions.push({id:'d',name:'높이',value:100});
  doc.variables.push({id:'v',name:'폭',expression:'높이'});
  doc.points[1]!.x = {kind:'formula',expression:'폭',offset:0,locked:false};
  doc.segments.push({...doc.segments[0]!,role:'centerline',id:'fold'});
  doc.pieces[0]!.centerlineSegmentId = 'fold';
  const read = loadDocument(JSON.stringify(doc));
  if (!read.ok) throw Error(read.error.message);
  const copy = duplicateDocument(read.value);
  const ids = (d:typeof doc) => [...d.dimensions,...d.variables,...d.points,...d.segments,...d.pieces].map(p=>p.id);
  expect(ids(copy).some(id=>ids(doc).includes(id))).toBe(false);
  expect(copy.pieces[0]?.centerlineSegmentId).toBe(copy.segments.at(-1)?.id);
  expect(validatePiece(copy,evaluateDocument(copy),copy.pieces[0]!.id).ok).toBe(true);
  expect(copy.points[1]?.x).toEqual(doc.points[1]!.x);
  copy.pieces[0]!.placement.x = 123;
  expect(read.value.pieces[0]!.placement.x).toBe(0);
  expect(loadDocument('{').ok).toBe(false);
});
