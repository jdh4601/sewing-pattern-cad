import { describe, expect, it } from 'vitest';
import type { AssistClient, AssistErrorCode, AssistOutcome } from '../../../src/ai/assistClient';
import { validateAssistCommand } from '../../../src/core/assist/commands';
import { buildAssistContext } from '../../../src/core/assist/context';
import { selectInLasso } from '../../../src/core/assist/lasso';
import { buildAssistPreview, type AssistPreview } from '../../../src/core/assist/preview';
import type { AssistCommand, AssistContext, AssistRejection } from '../../../src/core/assist/types';
import { deletePoint } from '../../../src/core/commands';
import { evaluateDocument } from '../../../src/core/evaluate';
import { createHistory, doCommand, undo } from '../../../src/core/history';
import { movePoint } from '../../../src/core/point';
import type { PatternDocument } from '../../../src/model/document';
import {
  createSequenceAssistClient,
  createStaticAssistClient,
  FakeAssistClient,
} from '../../support/fakeAssistClient';
import { applyPrecondition, loadEvalSuite, loadPracticeSkirt, type AssistEvalCase } from './helpers';

const MAX_CLARIFICATIONS = 2;

type SessionResult =
  | { status: 'preview'; preview: AssistPreview; questionsAsked: number }
  | { status: 'cannot'; reason: string; questionsAsked: number }
  | { status: 'rejected'; rejection: AssistRejection; questionsAsked: number }
  | { status: 'manual-fallback'; message: string; questionsAsked: number }
  | { status: 'error'; code: AssistErrorCode; message: string; questionsAsked: number };

/** Runs the full lasso -> context -> client -> clarification -> validation -> preview flow. */
async function runAssistSession(
  doc: PatternDocument,
  evalCase: AssistEvalCase,
  client: AssistClient,
  answers: readonly string[],
): Promise<SessionResult> {
  const evaluated = evaluateDocument(doc);
  const selection = selectInLasso(doc, evaluated, evalCase.lasso);
  const targetIds = selection.targets.map((el) => el.id);
  const clarifications: AssistContext['clarifications'] = [];

  for (let attempt = 0; attempt <= MAX_CLARIFICATIONS; attempt++) {
    const context = buildAssistContext(doc, evaluated, selection, evalCase.request, clarifications);
    const outcome = await client.ask(context);
    if (!outcome.ok) {
      return { status: 'error', code: outcome.error.code, message: outcome.error.message, questionsAsked: clarifications.length };
    }
    const { reply } = outcome;
    if (reply.kind === 'cannot') {
      return { status: 'cannot', reason: reply.reason, questionsAsked: clarifications.length };
    }
    if (reply.kind === 'question') {
      if (clarifications.length >= MAX_CLARIFICATIONS) {
        return {
          status: 'manual-fallback',
          message: '대상을 확정하지 못했습니다. 도면에서 직접 선택해 수정해 주세요.',
          questionsAsked: clarifications.length,
        };
      }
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
    status: 'manual-fallback',
    message: '대상을 확정하지 못했습니다. 도면에서 직접 선택해 수정해 주세요.',
    questionsAsked: clarifications.length,
  };
}

function buildFakeOutcomesForCase(item: AssistEvalCase): AssistOutcome[] {
  if (item.category === 'clear') {
    return [{
      ok: true,
      reply: {
        kind: 'commands',
        commands: [...(item.expectedCommands ?? [])],
        summary: item.expectedSummary ?? item.title,
      },
    }];
  }
  if (item.category === 'ambiguous') {
    const turns: AssistOutcome[] = (item.clarificationScript ?? []).map((turn) => ({
      ok: true,
      reply: { kind: 'question', question: turn.question, options: [...turn.options] },
    }));
    turns.push({
      ok: true,
      reply: {
        kind: 'commands',
        commands: [...(item.resolvedCommands ?? [])],
        summary: item.resolvedSummary ?? item.title,
      },
    });
    return turns;
  }
  return [{ ok: true, reply: { kind: 'cannot', reason: item.expectedReason ?? '실행할 수 없습니다.' } }];
}

describe('20-request evaluation suite with fake AssistClient (PRD §7.4)', () => {
  const suite = loadEvalSuite();

  it.each(suite.cases.filter((c) => c.category === 'clear'))(
    'clear case $id ($title): resolves without clarification, previews without mutating, undoes in 1 step',
    async (item) => {
      const doc = applyPrecondition(loadPracticeSkirt(), item.precondition);
      const snapshot = structuredClone(doc);
      const client = createSequenceAssistClient(buildFakeOutcomesForCase(item));

      const result = await runAssistSession(doc, item, client, []);
      expect(doc).toEqual(snapshot);
      expect(result.status).toBe('preview');
      expect(result.questionsAsked).toBe(0);
      expect(client.calls).toHaveLength(1);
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
    'ambiguous case $id ($title): asks <= 2 clarifications before producing a valid preview',
    async (item) => {
      const doc = applyPrecondition(loadPracticeSkirt(), item.precondition);
      const snapshot = structuredClone(doc);
      const script = item.clarificationScript ?? [];
      const client = createSequenceAssistClient(buildFakeOutcomesForCase(item));

      const result = await runAssistSession(doc, item, client, script.map((t) => t.answer));
      expect(doc).toEqual(snapshot);
      expect(result.status).toBe('preview');
      expect(result.questionsAsked).toBe(script.length);
      expect(result.questionsAsked).toBeLessThanOrEqual(MAX_CLARIFICATIONS);
      expect(client.calls).toHaveLength(script.length + 1);
      // Verify prior clarification turns are forwarded in AssistContext.
      expect(client.calls.at(-1)?.clarifications).toHaveLength(script.length);
    },
  );

  it.each(suite.cases.filter((c) => c.category === 'impossible'))(
    'impossible case $id ($title): refuses before changing the document',
    async (item) => {
      const doc = applyPrecondition(loadPracticeSkirt(), item.precondition);
      const snapshot = structuredClone(doc);
      const client = createSequenceAssistClient(buildFakeOutcomesForCase(item));

      const result = await runAssistSession(doc, item, client, []);
      expect(result.status).toBe('cannot');
      expect(doc).toEqual(snapshot);

      // Independent local guard check even if a model attempted the forbidden action.
      if (item.attemptedCommand) {
        const evaluated = evaluateDocument(doc);
        const selection = selectInLasso(doc, evaluated, item.lasso);
        const checked = validateAssistCommand(
          doc, evaluated, item.attemptedCommand, selection.targets.map((t) => t.id),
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

describe('clarification cap and offline/no-key resilience (PRD R14, §7.4 #3)', () => {
  const ambiguousCase = loadEvalSuite().cases.find((c) => c.id === 'ambiguous-01')!;

  it('stops after at most 2 clarification questions and guides manual selection', async () => {
    const doc = loadPracticeSkirt();
    const snapshot = structuredClone(doc);
    const stubbornClient = new FakeAssistClient(() => ({
      ok: true,
      reply: {
        kind: 'question',
        question: '어느 점을 옮길까요?',
        options: [{ label: '앞판 허리 옆점', elementId: 'front-side-waist' }],
      },
    }));

    const result = await runAssistSession(doc, ambiguousCase, stubbornClient, ['잘 모르겠어요', '아무거나']);
    expect(result.status).toBe('manual-fallback');
    expect(result.questionsAsked).toBe(2);
    // Initial turn + 2 follow-ups = 3 calls max; never asks a 3rd question.
    expect(stubbornClient.calls).toHaveLength(3);
    expect(doc).toEqual(snapshot);
  });

  it.each(['no-key', 'auth', 'rate-limit', 'network', 'refusal', 'invalid-reply'] as const)(
    'preserves the document on %s error and keeps normal CAD editing functional',
    async (code) => {
      const doc = loadPracticeSkirt();
      const snapshot = structuredClone(doc);
      const client = createStaticAssistClient({
        ok: false,
        error: { code, message: `오류(${code})` },
      });

      const result = await runAssistSession(doc, ambiguousCase, client, []);
      expect(result).toMatchObject({ status: 'error', code });
      expect(doc).toEqual(snapshot);

      // Existing direct editing works independently of any API key or network state.
      const moved = movePoint(doc, 'front-hip', { x: 5, y: 0 });
      expect(evaluateDocument(moved).points.get('front-hip')?.x.value).toBe(265);
    },
  );
});
