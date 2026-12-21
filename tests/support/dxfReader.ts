import type { Vec2 } from '../../src/model/document';

interface Group {
  code: number;
  value: string;
}

interface DxfPath {
  layer: string;
  closed: boolean;
  vertices: Vec2[];
}

function groupsIn(text: string): Group[] {
  const lines = text.replace(/\r?\n$/, '').split(/\r?\n/);
  if (lines.length % 2 !== 0) throw new Error('Incomplete DXF group pair');
  const groups: Group[] = [];
  for (let index = 0; index < lines.length; index += 2) {
    const code = lines[index]?.trim();
    const value = lines[index + 1]?.trim();
    if (!code || !/^\d+$/.test(code) || value === undefined) {
      throw new Error(`Malformed DXF group at line ${index + 1}`);
    }
    groups.push({ code: Number(code), value });
  }
  return groups;
}

function field(groups: readonly Group[], code: number): string | undefined {
  return groups.find((group) => group.code === code)?.value;
}

function number(value: string | undefined): number {
  if (!value || !Number.isFinite(Number(value))) throw new Error(`Invalid numeric DXF field: ${value}`);
  return Number(value);
}

function* entitiesIn(groups: readonly Group[]) {
  let start = 0;
  while (start < groups.length) {
    const first = groups[start];
    if (first?.code !== 0) throw new Error('DXF entity requires a type');
    let end = start + 1;
    while (end < groups.length && groups[end]?.code !== 0) end++;
    yield { type: first.value, fields: groups.slice(start + 1, end) };
    start = end;
  }
}

function readPaths(groups: readonly Group[]): DxfPath[] {
  const paths: DxfPath[] = [];
  let polyline: DxfPath | undefined;
  for (const { type, fields } of entitiesIn(groups)) {
    if (type === 'POLYLINE') {
      if (polyline) throw new Error('POLYLINE missing SEQEND');
      polyline = { layer: field(fields, 8) ?? '0', closed: (number(field(fields, 70) ?? '0') & 1) === 1, vertices: [] };
    }
    if (type === 'VERTEX') {
      if (!polyline) throw new Error('Unexpected VERTEX');
      polyline.vertices.push({ x: number(field(fields, 10)), y: number(field(fields, 20)) });
    }
    if (type === 'SEQEND') {
      if (!polyline || polyline.vertices.length < 2) throw new Error('Malformed POLYLINE');
      paths.push(polyline);
      polyline = undefined;
    }
    if (type === 'LINE') {
      paths.push({
        layer: field(fields, 8) ?? '0',
        closed: false,
        vertices: [
          { x: number(field(fields, 10)), y: number(field(fields, 20)) },
          { x: number(field(fields, 11)), y: number(field(fields, 21)) },
        ],
      });
    }
  }
  if (polyline) throw new Error('POLYLINE missing SEQEND');
  return paths;
}

function section(groups: readonly Group[], name: string): Group[] {
  const start = groups.findIndex(({ code, value }, index) =>
    code === 0 && value === 'SECTION' && groups[index + 1]?.code === 2 && groups[index + 1]?.value === name);
  if (start < 0) throw new Error(`DXF missing ${name} section`);
  const end = groups.findIndex(({ code, value }, index) => index > start && code === 0 && value === 'ENDSEC');
  if (end < 0) throw new Error(`Unterminated DXF ${name} section`);
  return groups.slice(start + 2, end);
}

/** Read only the HEADER and R12 entities needed to check the export contract. */
export function readDxf(text: string): { units: number | undefined; paths: DxfPath[] } {
  const groups = groupsIn(text);
  const marker = groups.at(-1);
  if (marker?.code !== 0 || marker.value !== 'EOF') throw new Error('DXF missing EOF');
  const header = section(groups, 'HEADER');
  const index = header.findIndex(({ code, value }) => code === 9 && value === '$INSUNITS');
  const units = index < 0 ? undefined : number(header[index + 1]?.value);
  return { units, paths: readPaths(section(groups, 'ENTITIES')) };
}
