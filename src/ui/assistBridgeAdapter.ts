import type { AssistClient, AssistOutcome } from '../ai/assistClient';
import type { LassoSelection } from '../core/assist/types';
import { AssistElementKind } from '../core/assist/types';
import type { PatternDocument } from '../model/document';

export interface BridgeClientOptions {
  url: string;
  token: string;
}

export type BridgeHealthResult =
  | { ok: true; message: string }
  | { ok: false; message: string };

export function normalizeBridgeUrl(raw: string): string {
  return raw.trim().replace(/\/+$/, '');
}

/**
 * Tiny adapter targeting Dev's task 33 `createBridgeAssistClient({ url, token })`
 * in src/ai/assistClient.ts without importing the SDK eagerly into the main bundle.
 */
export function createLazyBridgeAssistClient(options: BridgeClientOptions): AssistClient {
  const url = normalizeBridgeUrl(options.url);
  const token = options.token.trim();

  return {
    async ask(context, signal): Promise<AssistOutcome> {
      const mod = (await import('../ai/assistClient')) as Record<string, unknown>;
      const factory = mod.createBridgeAssistClient;
      if (typeof factory === 'function') {
        const client = (factory as (opts: BridgeClientOptions) => AssistClient)({ url, token });
        return client.ask(context, signal);
      }
      return {
        ok: false,
        error: {
          code: 'network',
          message: '로컬 브리지 클라이언트가 아직 연결되지 않았습니다.',
        },
      };
    },
  };
}

/**
 * Checks GET /health on the user's local assist bridge (`npm run assist-bridge`).
 */
export async function checkBridgeHealth(
  url: string,
  token: string,
  fetchImpl: typeof fetch = fetch,
): Promise<BridgeHealthResult> {
  const base = normalizeBridgeUrl(url);
  if (!base) {
    return { ok: false, message: '브리지 주소를 입력하세요.' };
  }
  try {
    const headers: Record<string, string> = {};
    if (token.trim()) {
      headers.Authorization = `Bearer ${token.trim()}`;
    }
    const response = await fetchImpl(`${base}/health`, { method: 'GET', headers });
    if (response.ok) {
      return { ok: true, message: '연결됨' };
    }
    if (response.status === 401 || response.status === 403) {
      return { ok: false, message: '토큰이 일치하지 않습니다.' };
    }
    return { ok: false, message: `브리지 오류 (${response.status})` };
  } catch {
    return { ok: false, message: '브리지에 연결할 수 없습니다. npm run assist-bridge 실행을 확인하세요.' };
  }
}

/**
 * Tiny UI adapter matching Dev's task 33 `exampleRequestFor(selection, doc)` signature
 * in src/core/assist/example.ts. Swap to direct import once task 33 lands.
 */
export function exampleRequestForSelection(
  selection: LassoSelection,
  document: PatternDocument,
): string {
  const first = selection.targets[0] ?? selection.nearestSuggestion;
  if (!first) return '여기 5 mm 바깥으로';

  if (first.kind === AssistElementKind.Point) {
    const point = document.points.find((p) => p.id === first.id);
    const piece = document.pieces.find((p) => p.id === first.pieceId);
    const rawLabel = point?.label?.trim() ?? '';
    const shortLabel =
      piece && rawLabel.startsWith(`${piece.name} `)
        ? rawLabel.slice(piece.name.length + 1)
        : rawLabel;
    if (shortLabel) {
      return `${shortLabel}을 5 mm 바깥으로`;
    }
    return '이 점을 5 mm 바깥으로';
  }

  return '이 선을 5 mm 늘려줘';
}
