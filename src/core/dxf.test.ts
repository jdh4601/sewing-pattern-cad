import { createSquareDocument } from '../model/samples';
import { writeDxf } from './dxf';
import { evaluateDocument } from './evaluate';

it('writes a placed R12 loop, an open guide and optional orthogonal check lines', () => {
  const doc = createSquareDocument();
  doc.pieces[0]!.placement = {x:3,y:7};
  doc.segments.push({...doc.segments[1]!,id:'g',role:'guide'});
  const render = (includeCheckLines: boolean) => {
    const file = writeDxf(doc,evaluateDocument(doc),{pieceIds:['square'],includeCheckLines});
    if (!file.ok) throw Error(file.error.message);
    return file.value.replaceAll('\r','');
  };
  const file = render(true);
  expect(file.includes('$INSUNITS\n70\n4\n9\n$MEASUREMENT\n70\n1')).toBe(true);
  expect(file.includes('AC1009')).toBe(true);
  const entities = file.split('\nENTITIES\n')[1]!;
  const [,outline,guide] = entities.split('0\nPOLYLINE\n');
  expect(outline!.includes('70\n1\n0\nVERTEX')).toBe(true);
  expect(outline!.split('VERTEX').length).toBe(5);
  expect(outline!.includes('10\n103\n20\n-107\n')).toBe(true);
  expect(guide!.includes('70\n0\n0\nVERTEX')).toBe(true);
  expect(entities.split('\nLINE\n8\nCHECK_100MM\n').length).toBe(3);
  expect(entities.split('\nLINE\n').length).toBe(3);
  expect(render(false).includes('\nLINE\n')).toBe(false);
});
