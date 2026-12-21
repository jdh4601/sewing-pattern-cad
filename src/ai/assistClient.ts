import type { AssistContext, AssistReply } from '../core/assist/types';
import { NotImplementedError } from '../core/notImplemented';

export type AssistErrorCode = 'no-key' | 'auth' | 'rate-limit' | 'network' | 'refusal' | 'invalid-reply';

export interface AssistError {
  code: AssistErrorCode;
  /** Korean, shown in the bubble. */
  message: string;
}

export type AssistOutcome = { ok: true; reply: AssistReply } | { ok: false; error: AssistError };

/** Injectable so UI tests and QA use a fake; the real one wraps @anthropic-ai/sdk (task 27). */
export interface AssistClient {
  ask(context: AssistContext, signal?: AbortSignal): Promise<AssistOutcome>;
}

export interface ClaudeAssistOptions {
  apiKey: string;
  /** Defaults to 'claude-opus-5-5' (PRD §7.3). */
  model?: string;
}

/** Task 27: real client. Browser-only, the user's own key, no server. */
export function createClaudeAssistClient(options: ClaudeAssistOptions): AssistClient {
  void options;
  throw new NotImplementedError('createClaudeAssistClient');
}

/** Task 27: request body exactly as it would be sent, for "전송 내용 보기" (PRD R17). */
export function describeAssistRequest(context: AssistContext): string {
  void context;
  throw new NotImplementedError('describeAssistRequest');
}
