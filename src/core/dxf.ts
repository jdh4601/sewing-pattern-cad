import type { EvaluatedDocument, Id, PatternDocument, Result, GeometryError, Vec2 } from '../model/document';
import { missing, segmentPolyline } from './segment';

export interface DxfOptions {
  pieceIds: readonly Id[];
  includeCheckLines: boolean;
}

type Tags = (string | number)[];

function header(check: boolean): Tags {
  const layers = ['0', 'OUTLINE', 'GUIDE', 'CENTERLINE'];
  if (check) layers.push('CHECK');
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
    tags.push(0, 'LINE', 8, 'CHECK', 10, -120, 20, 20, 30, 0, 11, -120+x, 21, 20+y, 31, 0);
  }
}

export function writeDxf(
  document: PatternDocument,
  evaluated: EvaluatedDocument,
  options: DxfOptions,
): Result<string, GeometryError> {
  const piece = document.pieces.find(p => p.id === options.pieceIds[0]);
  if (!piece || options.pieceIds.length !== 1) return missing();
  const segments = document.segments.filter(s => s.pieceId === piece.id);
  const outline: Vec2[] = [];
  for (const step of piece.outline) {
    const segment = segments.find(s => s.id === step.segmentId);
    if (!segment) return missing();
    const path = segmentPolyline(segment, evaluated);
    if (!path.ok) return path;
    if (step.reversed) path.value.reverse();
    for (const point of path.value.slice(0, -1)) outline.push(point);
  }
  const tags = header(options.includeCheckLines);
  polyline(tags, 'OUTLINE', outline, piece.placement);
  for (const segment of segments) {
    if (segment.role === 'outline') continue;
    const path = segmentPolyline(segment, evaluated);
    if (!path.ok) return path;
    polyline(tags, segment.role.toUpperCase(), path.value, piece.placement);
  }
  if (options.includeCheckLines) checks(tags);
  tags.push(0, 'ENDSEC', 0, 'EOF');
  return { ok: true, value: tags.join('\r\n') + '\r\n' };
}
