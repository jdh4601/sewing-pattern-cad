import type { EvaluatedDocument, Id, PatternDocument, Result, Vec2 } from '../model/document';
import { prepareExport, type ExportError } from './exportCheck';

export interface DxfOptions {
  pieceIds: readonly Id[];
  includeCheckLines: boolean;
}

type Tags = (string | number)[];

function header(check: boolean): Tags {
  const layers = ['0', 'OUTLINE', 'GUIDE', 'CENTERLINE'];
  if (check) layers.push('CHECK_100MM');
  return [
    0, 'SECTION', 2, 'HEADER', 9, '$ACADVER', 1, 'AC1009',
    9, '$INSUNITS', 70, 4, 9, '$MEASUREMENT', 70, 1, 0, 'ENDSEC',
    0, 'SECTION', 2, 'TABLES', 0, 'TABLE', 2, 'LTYPE', 70, 1,
    0, 'LTYPE', 2, 'CONTINUOUS', 70, 0, 3, 'Solid line', 72, 65, 73, 0, 40, 0, 0, 'ENDTAB',
    0, 'TABLE', 2, 'LAYER', 70, layers.length,
    ...layers.flatMap(layer => [0, 'LAYER', 2, layer, 70, 0, 62, 7, 6, 'CONTINUOUS']),
    0, 'ENDTAB', 0, 'ENDSEC', 0, 'SECTION', 2, 'ENTITIES',
  ];
}

function polyline(tags: Tags, layer: string, points: Vec2[], placement: Vec2) {
  const closed = layer === 'OUTLINE';
  tags.push(0, 'POLYLINE', 8, layer, 66, 1, 10, 0, 20, 0, 30, 0, 70, closed ? 1 : 0);
  for (const p of points) {
    tags.push(0, 'VERTEX', 8, layer, 10, p.x + placement.x, 20, -(p.y + placement.y), 30, 0);
  }
  tags.push(0, 'SEQEND', 8, layer);
}

function checks(tags: Tags) {
  for (const [x,y] of [[100,0],[0,100]] as const) {
    tags.push(0, 'LINE', 8, 'CHECK_100MM', 10, -120, 20, 20, 30, 0, 11, -120+x, 21, 20+y, 31, 0);
  }
}

export function writeDxf(
  document: PatternDocument,
  evaluated: EvaluatedDocument,
  options: DxfOptions,
): Result<string, ExportError> {
  const result = prepareExport(document, evaluated, options.pieceIds);
  if (!result.ok) return result;
  const tags = header(options.includeCheckLines);
  for (const { piece, loop, lines } of result.value) {
    polyline(tags, 'OUTLINE', loop.slice(0, -1), piece.placement);
    for (const { role, points } of lines) polyline(tags, role.toUpperCase(), points, piece.placement);
  }
  if (options.includeCheckLines) checks(tags);
  tags.push(0, 'ENDSEC', 0, 'EOF');
  return { ok: true, value: tags.join('\r\n') + '\r\n' };
}
