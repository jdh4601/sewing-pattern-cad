// @vitest-environment node
import { afterAll, describe, expect, it } from 'vitest';
import { validateAssistCommand } from '../../src/core/assist/commands';
import { buildAssistContext } from '../../src/core/assist/context';
import { selectInLasso } from '../../src/core/assist/lasso';
import { buildAssistPreview, type AssistPreview } from '../../src/core/assist/preview';
import type { AssistCommand, AssistContext, AssistRejection, AssistReply } from '../../src/core/assist/types';
import { deletePoint } from '../../src/core/commands';
import { evaluateDocument } from '../../src/core/evaluate';
import { createHistory, doCommand, undo } from '../../src/core/history';
import type { PatternDocument } from '../../src/model/document';
import {
  applyPrecondition,
  loadEvalSuite,
  loadPracticeSkirt,
  type AssistEvalCase,
} from '../acceptance/assist/helpers';
import {
  FIXTURE_CLI,
  startTestBridge,
  VALID_EDITOR_ORIGIN,
  type RunningBridge,
} from './bridgeHarness';

const MAX_CLARIFICATIONS = 2;

type BridgeResponse =
  | { ok: true; reply: AssistReply }
  | { ok: false; error: { code: string; message: string } };

type SessionOutcome =
  | { status: 'preview'; preview: AssistPreview; questionsAsked: number }
  | { status: 'cannot'; reason: string; questionsAsked: number }
  | { status: 'rejected'; rejection: AssistRejection; questionsAsked: number }
  | { status: 'error'; code: string; message: string; questionsAsked: number };

async function sendToBridge(
  bridge: RunningBridge,
  context: AssistContext,
  sentBodies: string[],
): Promise<BridgeResponse> {
  const body = JSON.stringify({ context });
  sentBodies.push(body);
  const res = await fetch(`${bridge.url}/assist`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${bridge.token}`,
      Origin: VALID_EDITOR_ORIGIN,
    },
    body,
  });
  return (await res.json()) as BridgeResponse;
}

async function runCaseThroughBridge(
  bridge: RunningBridge,
  doc: PatternDocument,
  item: AssistEvalCase,
  answers: readonly string[],
  sentBodies: string[],
): Promise<SessionOutcome> {
  const evaluated = evaluateDocument(doc);
  const selection = selectInLasso(doc, evaluated, item.lasso);
  const targetIds = selection.targets.map((el) => el.id);
  const clarifications: AssistContext['clarifications'] = [];

  for (let turn = 0; turn <= MAX_CLARIFICATIONS; turn++) {
    const context = buildAssistContext(doc, evaluated, selection, item.request, clarifications);
    const response = await sendToBridge(bridge, context, sentBodies);
    if (!response.ok) {
      return {
        status: 'error',
        code: response.error.code,
        message: response.error.message,
        questionsAsked: clarifications.length,
      };
    }

    const { reply } = response;
    if (reply.kind === 'cannot') {
      return { status: 'cannot', reason: reply.reason, questionsAsked: clarifications.length };
    }
    if (reply.kind === 'question') {
      const answer = answers[clarifications.length] ?? reply.options[0]?.label ?? '';
      clarifications.push({ question: reply.question, answer });
      continue;
    }

    const validated: AssistCommand[] = [];
    for (const cmd of reply.commands) {
      const checked = validateAssistCommand(doc, evaluated, cmd, targetIds);
      if (!checked.ok) {
        return { status: 'rejected', rejection: checked.error, questionsAsked: clarifications.length };
      }
      validated.push(checked.value);
    }

    const preview = buildAssistPreview(doc, evaluated, validated);
    if (!preview.ok) {
      return { status: 'rejected', rejection: preview.error, questionsAsked: clarifications.length };
    }
    return { status: 'preview', preview: preview.value, questionsAsked: clarifications.length };
  }

  return {
    status: 'error',
    code: 'clarification-cap',
    message: '최대 되묻기 횟수를 초과했습니다.',
    questionsAsked: clarifications.length,
  };
}

describe('20-case assist-eval flow through the local bridge with fake CLI (PRD §7.4)', () => {
  const suite = loadEvalSuite();
  let sharedBridge: RunningBridge | undefined;

  async function getBridge(): Promise<RunningBridge> {
    sharedBridge ??= await startTestBridge({ cliPath: FIXTURE_CLI.eval });
    return sharedBridge;
  }

  afterAll(async () => {
    await sharedBridge?.stop();
    sharedBridge = undefined;
  });

  it.each(suite.cases.filter((c) => c.category === 'clear'))(
    'clear $id ($title): resolves via bridge without clarification, previews and undoes in 1 step',
    async (item) => {
      const bridge = await getBridge();
      const doc = applyPrecondition(loadPracticeSkirt(), item.precondition);
      const snapshot = structuredClone(doc);
      const sentBodies: string[] = [];

      const result = await runCaseThroughBridge(bridge, doc, item, [], sentBodies);
      expect(doc).toEqual(snapshot);
      expect(result.status).toBe('preview');
      expect(result.questionsAsked).toBe(0);
      expect(sentBodies).toHaveLength(1);
      for (const body of sentBodies) {
        expect(body).not.toContain(bridge.token);
        expect(body).not.toContain('960');
      }
      if (result.status !== 'preview') return;

      const history = doCommand(createHistory(doc), result.preview.next);
      if (item.expectedPointAfter) {
        const pt = evaluateDocument(history.present).points.get(item.expectedPointAfter.pointId);
        expect(pt?.x.value).toBeCloseTo(item.expectedPointAfter.x, 3);
        expect(pt?.y.value).toBeCloseTo(item.expectedPointAfter.y, 3);
      }
      expect(undo(history).present).toEqual(doc);
    },
  );

  it.each(suite.cases.filter((c) => c.category === 'ambiguous'))(
    'ambiguous $id ($title): clarifies via bridge in <= 2 turns and produces a valid preview',
    async (item) => {
      const bridge = await getBridge();
      const doc = applyPrecondition(loadPracticeSkirt(), item.precondition);
      const snapshot = structuredClone(doc);
      const script = item.clarificationScript ?? [];
      const sentBodies: string[] = [];

      const result = await runCaseThroughBridge(
        bridge,
        doc,
        item,
        script.map((turn) => turn.answer),
        sentBodies,
      );
      expect(doc).toEqual(snapshot);
      expect(result.status).toBe('preview');
      expect(result.questionsAsked).toBe(script.length);
      expect(result.questionsAsked).toBeLessThanOrEqual(MAX_CLARIFICATIONS);
      expect(sentBodies).toHaveLength(script.length + 1);
      for (const body of sentBodies) {
        expect(body).not.toContain(bridge.token);
      }
    },
  );

  it.each(suite.cases.filter((c) => c.category === 'impossible'))(
    'impossible $id ($title): refuses via bridge without mutating the document',
    async (item) => {
      const bridge = await getBridge();
      const doc = applyPrecondition(loadPracticeSkirt(), item.precondition);
      const snapshot = structuredClone(doc);
      const sentBodies: string[] = [];

      const result = await runCaseThroughBridge(bridge, doc, item, [], sentBodies);
      expect(result.status).toBe('cannot');
      expect(doc).toEqual(snapshot);

      if (item.attemptedCommand) {
        const evaluated = evaluateDocument(doc);
        const selection = selectInLasso(doc, evaluated, item.lasso);
        const checked = validateAssistCommand(
          doc,
          evaluated,
          item.attemptedCommand,
          selection.targets.map((t) => t.id),
        );
        expect(checked).toMatchObject({ ok: false, error: { code: item.expectedRejectionCode } });
      }
      if (item.expectedRejectionCode === 'referenced-point') {
        expect(deletePoint(doc, 'front-hip')).toMatchObject({
          ok: false,
          error: { code: 'referenced-point' },
        });
      }
    },
  );
});
