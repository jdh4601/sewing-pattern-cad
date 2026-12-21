import { createSquareDocument } from '../model/samples';
import { collectNames, evaluateFormula, parseFormula } from './formula';
import { evaluateDocument } from './evaluate';

it('parses Hangul, unary minus, parentheses, decimals and left associative arithmetic', () => {
  const scope = new Map([['엉덩이둘레', 960], ['전체여유량', 80]]);
  expect(evaluateFormula('(엉덩이둘레 + 전체여유량) / 4', scope)).toEqual({ok:true,value:260});
  expect(evaluateFormula('-.5 * -2 + 8/2/2 - 3.25', scope)).toEqual({ok:true,value:-.25});
  const parsed = parseFormula('a_1 - (-폭 + a_1) * b');
  expect(parsed.ok && collectNames(parsed.value)).toEqual(['a_1', '폭', 'b']);
});

it('reports precise input errors and rejects comparisons and overflow', () => {
  for (const [expr, position] of [['1 < 2',2],['',0],['(1',2],['1 2',2],['++1',0],['2..1',2]]) {
    expect(evaluateFormula(String(expr), new Map())).toMatchObject({error:{code:'syntax',position}});
  }
  expect(evaluateFormula('1 + 폭', new Map())).toMatchObject({error:{code:'unknown-name',name:'폭',position:4}});
  expect(evaluateFormula('1/(3-3)', new Map())).toMatchObject({error:{code:'division-by-zero'}});
  expect(evaluateFormula('9'.repeat(320), new Map())).toMatchObject({error:{code:'non-finite'}});
  expect(evaluateFormula('a*a',new Map([['a',1e300]]))).toMatchObject({error:{code:'non-finite'}});
});

it('resolves forward references and isolates cycles and point errors', () => {
  const doc = createSquareDocument();
  doc.variables = ['b','a','d*2','3'].map((expression,i) => ({id:String(i), name:'abcd'[i]!, expression}));
  const axis = {kind:'formula', expression:'a', offset:2, locked:false} as const;
  doc.points[0]!.x = axis;
  doc.points[0]!.y = {...axis, expression:'x'};
  doc.points[1]!.x = {...axis, expression:'c'};
  const {points, errors, scope} = evaluateDocument(doc);
  expect(scope.get('c')).toBe(6);
  expect(points.has('p1')).toBe(false);
  expect(points.get('p2')?.x).toEqual({base:6,offset:2,value:8});
  expect(errors.map(e => e.error.code)).toEqual(['cycle','cycle','cycle','unknown-name']);
  expect(errors[3]?.field).toEqual({kind:'point',id:'p1',axis:'y'});
});
