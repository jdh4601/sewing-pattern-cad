import { expect, it } from 'vitest';
import { readDxf } from './dxfReader';
import { createSequenceAssistClient } from './fakeAssistClient';
import { maximumSampledDeviation, referenceLength } from './referenceSpline';

it('reads a hand-written DXF independently of the exporter', () => {
  const input = [
    '0', 'SECTION', '2', 'HEADER', '9', '$INSUNITS', '70', '4', '0', 'ENDSEC',
    '0', 'SECTION', '2', 'ENTITIES',
    '0', 'POLYLINE', '8', 'Outer', '70', '9',
    '0', 'VERTEX', '10', '0', '20', '0',
    '0', 'VERTEX', '10', '100', '20', '-30',
    '0', 'VERTEX', '10', '0', '20', '-30', '0', 'SEQEND',
    '0', 'LINE', '8', 'Check', '10', '0', '20', '0', '11', '100', '21', '0',
    '0', 'ENDSEC', '0', 'EOF',
  ].join('\r\n');
  expect(readDxf(input)).toEqual({
    units: 4,
    paths: [
      { layer: 'Outer', closed: true, vertices: [{ x: 0, y: 0 }, { x: 100, y: -30 }, { x: 0, y: -30 }] },
      { layer: 'Check', closed: false, vertices: [{ x: 0, y: 0 }, { x: 100, y: 0 }] },
    ],
  });
  expect(() => readDxf(input.replace('SEQEND', 'POINT'))).toThrow('missing SEQEND');
});

it('recovers the exact length of a straight cubic and detects a shortcut through a bowed curve', () => {
  const p0 = { x: 0, y: 0 };
  const p3 = { x: 30, y: 40 };
  expect(referenceLength([{ p0, c1: { x: 10, y: 40 / 3 }, c2: { x: 20, y: 80 / 3 }, p3 }])).toBeCloseTo(50, 9);
  expect(maximumSampledDeviation([{
    p0, c1: { x: 0, y: 20 }, c2: { x: 30, y: 20 }, p3: { x: 30, y: 0 },
  }], [p0, { x: 30, y: 0 }])).toBeCloseTo(15, 9);
});

it('records cloned AssistContext calls and respects AbortSignal in FakeAssistClient', async () => {
  const client = createSequenceAssistClient([
    { ok: true, reply: { kind: 'cannot', reason: '잠긴 축입니다.' } },
  ]);
  const ctx = { request: '이동', targets: [], references: [], clarifications: [] };
  const first = await client.ask(ctx);
  ctx.request = '변조됨';
  expect(first).toEqual({ ok: true, reply: { kind: 'cannot', reason: '잠긴 축입니다.' } });
  expect(client.calls).toHaveLength(1);
  expect(client.calls[0]?.request).toBe('이동');

  const controller = new AbortController();
  controller.abort();
  const aborted = await client.ask(ctx, controller.signal);
  expect(aborted).toMatchObject({ ok: false, error: { code: 'network' } });
});
