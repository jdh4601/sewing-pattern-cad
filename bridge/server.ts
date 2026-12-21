// Contract stub (PLAN §10 task 32). Dev implements it.
// Protocol: POST /assist with header `Authorization: Bearer <token>` and JSON
// body `{ context: AssistContext }` (shape of src/core/assist/types.ts).
// Response: `{ ok: true, reply: AssistReply }` or
// `{ ok: false, error: { code, message } }` with code one of
// 'auth' | 'bad-request' | 'timeout' | 'cli-error' | 'invalid-reply'.
// GET /health with the same header answers `{ ok: true }` for the settings
// "연결 확인" button.

export const DEFAULT_BRIDGE_PORT = 8787;

export function startBridge(): never {
  throw new Error('NotImplementedError: bridge/server.ts (PLAN §10 task 32)');
}
