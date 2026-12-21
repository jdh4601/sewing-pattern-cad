import type { AssistClient, AssistOutcome } from '../../src/ai/assistClient';
import type { AssistContext } from '../../src/core/assist/types';

export type FakeAssistHandler = (context: AssistContext, callIndex: number) => AssistOutcome;

/**
 * Deterministic fake AssistClient for QA acceptance tests.
 * Never imports runtime modules from src/core; records every context sent to ask().
 */
export class FakeAssistClient implements AssistClient {
  readonly calls: AssistContext[] = [];
  private readonly handler: FakeAssistHandler;

  constructor(handler: FakeAssistHandler) {
    this.handler = handler;
  }

  async ask(context: AssistContext, signal?: AbortSignal): Promise<AssistOutcome> {
    if (signal?.aborted) {
      return { ok: false, error: { code: 'network', message: '요청이 취소되었습니다.' } };
    }
    const snapshot = structuredClone(context);
    this.calls.push(snapshot);
    return this.handler(snapshot, this.calls.length - 1);
  }
}

export function createStaticAssistClient(outcome: AssistOutcome): FakeAssistClient {
  return new FakeAssistClient(() => outcome);
}

export function createSequenceAssistClient(outcomes: readonly AssistOutcome[]): FakeAssistClient {
  return new FakeAssistClient((_context, index) => {
    const outcome = outcomes[Math.min(index, outcomes.length - 1)];
    if (!outcome) {
      return { ok: false, error: { code: 'invalid-reply', message: '예정된 가짜 응답이 없습니다.' } };
    }
    return outcome;
  });
}
