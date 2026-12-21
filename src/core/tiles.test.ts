import { tileA4 } from './tiles';
import { alignmentMarks, checkLines } from './marks';

it('covers offset drawings with precisely ten millimetres of overlap on each seam', () => {
  const tiles = tileA4({x:-50,y:70,width:430,height:550});
  const first = tiles[0]!, right = tiles[1]!, below = tiles.find(t=>t.row===1)!;
  expect(first.x+first.width-right.x).toBe(10);
  expect(first.y+first.height-below.y).toBe(10);
  const end = tiles.at(-1)!;
  expect(end.x+end.width>=380 && end.y+end.height>=620).toBe(true);
  expect(end.page).toBe(tiles.length);
  const shared = (tile:typeof first) => alignmentMarks(tile).filter(m =>
    alignmentMarks(first).some(p=>p.x===m.x && p.y===m.y));
  expect(shared(right).length).toBe(2);
  expect(shared(below).length).toBe(2);
  expect(tileA4({...first}).length).toBe(1);
});

it('preserves orthogonal 100 mm standards in the margins', () => {
  const lines = checkLines(210,297);
  expect(lines.map(({a,b})=>[b.x-a.x,b.y-a.y])).toEqual([[100,0],[0,100]]);
});
