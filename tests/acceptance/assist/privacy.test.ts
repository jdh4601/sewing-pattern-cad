import { describe, expect, it } from 'vitest';
import { describeAssistRequest } from '../../../src/ai/assistClient';
import { buildAssistContext } from '../../../src/core/assist/context';
import { selectInLasso } from '../../../src/core/assist/lasso';
import type { LassoPath } from '../../../src/core/assist/types';
import { evaluateDocument } from '../../../src/core/evaluate';
import type { PatternDocument } from '../../../src/model/document';
import { createStaticAssistClient } from '../../support/fakeAssistClient';
import { loadPracticeSkirt } from './helpers';

const SENTINEL_BRIDGE_TOKEN = 'bridge-qa-token-DO-NOT-PUT-IN-BODY-987654';
const SENTINEL_DIMENSIONS = {
  hip: 973,
  ease: 87,
  waist: 741,
} as const;

const FRONT_HIP_LASSO: LassoPath = [
  { x: 240, y: 180 },
  { x: 290, y: 180 },
  { x: 290, y: 220 },
  { x: 240, y: 220 },
];

function skirtWithSentinelDimensions(): PatternDocument {
  const doc = loadPracticeSkirt();
  return {
    ...doc,
    dimensions: [
      { id: 'hip', name: '엉덩이둘레', value: SENTINEL_DIMENSIONS.hip },
      { id: 'ease', name: '전체여유량', value: SENTINEL_DIMENSIONS.ease },
      { id: 'waist', name: '허리둘레', value: SENTINEL_DIMENSIONS.waist },
    ],
  };
}

function assertNoSensitiveValues(serialized: string): void {
  expect(serialized).not.toContain(String(SENTINEL_DIMENSIONS.hip));
  expect(serialized).not.toContain(String(SENTINEL_DIMENSIONS.ease));
  expect(serialized).not.toContain(String(SENTINEL_DIMENSIONS.waist));
  expect(serialized).not.toContain(SENTINEL_BRIDGE_TOKEN);
  expect(serialized).not.toMatch(/Bearer\s+\S+/i);
}

describe('assist context and bridge request privacy (PRD R17, §7.4 #4)', () => {
  it('excludes all dimension values and bridge tokens from AssistContext and separates targets from references', async () => {
    const doc = skirtWithSentinelDimensions();
    const evaluated = evaluateDocument(doc);
    const selection = selectInLasso(doc, evaluated, FRONT_HIP_LASSO);
    const context = buildAssistContext(doc, evaluated, selection, '여기 5 mm 바깥으로', []);

    const bridgeBody = JSON.stringify({ context });
    assertNoSensitiveValues(bridgeBody);
    expect(context.request).toBe('여기 5 mm 바깥으로');

    const targetIds = new Set(context.targets.map((el) => el.id));
    expect(targetIds.has('front-hip')).toBe(true);
    for (const ref of context.references) {
      expect(targetIds.has(ref.id)).toBe(false);
    }

    const client = createStaticAssistClient({
      ok: true,
      reply: {
        kind: 'commands',
        commands: [{ type: 'offset_point', pointId: 'front-hip', axis: 'x', deltaMm: 5 }],
        summary: '앞판 엉덩이 옆점 X 보정을 +5 mm 변경합니다.',
      },
    });
    await client.ask(context);
    expect(client.calls).toHaveLength(1);
    assertNoSensitiveValues(JSON.stringify({ context: client.calls[0] }));
  });

  it('excludes dimension values and bridge token from describeAssistRequest ("전송 내용 보기")', () => {
    const doc = skirtWithSentinelDimensions();
    const evaluated = evaluateDocument(doc);
    const selection = selectInLasso(doc, evaluated, FRONT_HIP_LASSO);
    const context = buildAssistContext(doc, evaluated, selection, '여기 5 mm 바깥으로', [
      { question: '어느 점을 옮길까요?', answer: '앞판 엉덩이 옆점' },
    ]);

    const bodyText = describeAssistRequest(context);
    expect(bodyText.length).toBeGreaterThan(0);
    expect(bodyText).toContain('여기 5 mm 바깥으로');
    assertNoSensitiveValues(bodyText);
  });

  it('formats a direct AssistContext in describeAssistRequest without embedding auth tokens', () => {
    const bodyText = describeAssistRequest({
      request: '여기 5 mm 바깥으로',
      targets: [
        { kind: 'point', id: 'front-hip', pieceId: 'front', description: '앞판 · 엉덩이 옆점 · 수식점 · 보정 0 mm' },
      ],
      references: [
        { kind: 'segment', id: 'back-side-upper', pieceId: 'back', description: '뒤판 · 위쪽 옆선 · 외곽선' },
      ],
      clarifications: [],
    });

    expect(bodyText).toContain('여기 5 mm 바깥으로');
    expect(bodyText).toContain('front-hip');
    expect(bodyText).not.toContain('Authorization');
    assertNoSensitiveValues(bodyText);
  });

  it('also excludes default skirt dimension values (960, 80) from bridge body and request preview', () => {
    const doc = loadPracticeSkirt();
    const evaluated = evaluateDocument(doc);
    const selection = selectInLasso(doc, evaluated, FRONT_HIP_LASSO);
    const context = buildAssistContext(doc, evaluated, selection, '여기 5 mm 바깥으로', []);

    for (const text of [JSON.stringify({ context }), describeAssistRequest(context)]) {
      expect(text).not.toContain('960');
      expect(text).not.toMatch(/(?:^|[^0-9])80(?:[^0-9]|$)/);
    }
  });

  it('falls back to piece name and position description for unnamed points (PRD §7.3)', () => {
    const doc = loadPracticeSkirt();
    const unnamed: PatternDocument = {
      ...doc,
      points: doc.points.map((pt) => (pt.id === 'front-hip' ? { ...pt, label: undefined } : pt)),
    };
    const evaluated = evaluateDocument(unnamed);
    const selection = selectInLasso(unnamed, evaluated, FRONT_HIP_LASSO);
    const context = buildAssistContext(unnamed, evaluated, selection, '여기 5 mm 바깥으로', []);

    const target = context.targets.find((el) => el.id === 'front-hip');
    expect(target).toBeDefined();
    expect(target?.description).toContain('앞판');
    expect(target?.description.trim().length).toBeGreaterThan(2);
  });
});
