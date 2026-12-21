import { createSquareDocument } from '../model/samples';
import { duplicateDocument } from './duplicate';
import { evaluateDocument } from './evaluate';
import { writeSinglePagePdf, writeTiledA4Pdf } from './pdf';
import { checkExportReadiness, prepareExport } from './exportCheck';
import { writeDxf } from './dxf';

it('exports selected pieces at their sheet placements and isolates invalid unselected pieces', () => {
  const doc = createSquareDocument();
  const copy = duplicateDocument(doc);
  const second = copy.pieces[0]!;
  second.placement = {x:150,y:30};
  doc.points.push(...copy.points);
  doc.segments.push(...copy.segments);
  doc.pieces.push(second);
  const run = (...pieceIds:string[]) => writeDxf(doc,evaluateDocument(doc),{pieceIds,includeCheckLines:false});
  const both = run('square',second.id);
  if (!both.ok) throw Error(both.error.message);
  expect(both.value.split('POLYLINE').length).toBe(3);
  expect(both.value.includes('10\r\n250\r\n20\r\n-130')).toBe(true);
  second.outline.pop();
  expect(run('square',second.id)).toMatchObject({error:{code:'open-outline'}});
  expect(run('square').ok).toBe(true);
  expect(run().ok).toBe(false);
  expect(run('unknown').ok).toBe(false);
});

it('blocks crossings and formula errors even when given an old good evaluation', () => {
  const doc = createSquareDocument();
  const before = evaluateDocument(doc);
  const options = {pieceIds:['square'],includeCheckLines:true};
  doc.points[2]!.x = {kind:'free',value:0};
  doc.points[3]!.x = {kind:'free',value:100};
  expect(writeDxf(doc,evaluateDocument(doc),options)).toMatchObject({error:{code:'self-intersection'}});
  doc.points[0]!.x = {kind:'formula',expression:'1/0',locked:false,offset:0};
  expect(checkExportReadiness(doc,before,['square']).reasons[0]?.error.code).toBe('division-by-zero');
  expect(writeDxf(doc,before,options).ok).toBe(false);
});

it('keeps formula codes, positions and names through every export path', async () => {
  const doc = createSquareDocument();
  doc.points[0]!.x = { kind: 'formula', expression: '1 + 폭', offset: 0, locked: false };
  const evaluated = evaluateDocument(doc);
  const options = { pieceIds: ['square'], includeCheckLines: false };
  const failure = { ok: false, error: { code: 'unknown-name', name: '폭', position: 4 } };
  expect(prepareExport(doc, evaluated, options.pieceIds)).toMatchObject(failure);
  expect(writeDxf(doc, evaluated, options)).toMatchObject(failure);
  expect(await writeSinglePagePdf(doc, evaluated, options)).toMatchObject(failure);
  expect(await writeTiledA4Pdf(doc, evaluated, options)).toMatchObject(failure);
});

it('distinguishes PDF layout failures from invalid geometry and font errors', async () => {
  const doc = createSquareDocument();
  doc.points[1]!.x = doc.points[2]!.x = { kind: 'free', value: 2_000_000 };
  const result = await writeTiledA4Pdf(doc, evaluateDocument(doc), { pieceIds: ['square'] });
  expect(result).toMatchObject({ ok: false, error: { code: 'pdf-error' } });
});
