# QA contract requests

## Core modules on the QA branch (03, 09–11, 13–15)

Editing, history, duplication, import, recovery, outline, and selected-piece
DXF tests use the integrated core exports directly as of `main` `65f3842`.
The scenario exercises the full PRD §2 sequence.

## PDF and tiled export (16–17)

The Dev branch published the single-page and tiled writer and the printable
tile bounds. QA now exercises these exports, measures the resulting PDF page
sizes and 100 mm lines, and reconstructs the printed A4 clipping windows to
verify overlap and curve continuity.

## DXF download test after integration (06, 15)

Please update the UI-owned assertion at `src/components/Download.test.tsx:30`.
It expects the fallback layer name `CHECK_100MM` while the integrated writer
exports `CHECK`. The independent DXF test confirms both 100 mm lines and their
separate layer. The UI test can assert the exported geometry or follow the
integrated writer's layer name.

## Local CLI bridge startup contract for QA tests (32, 35)

`tests/bridge/` spawns `node bridge/server.ts` as an independent black-box
process using environment variables:

- `ASSIST_BRIDGE_CLI`: path to an executable fake CLI script under `tests/bridge/fixtures/`
- `ASSIST_BRIDGE_PORT=0` and `PORT=0`: bind an ephemeral port on `127.0.0.1`
- `ASSIST_BRIDGE_TIMEOUT_MS`: optional CLI execution timeout in ms (used as `250` in the timeout acceptance test)

On startup, `tests/bridge/bridgeHarness.ts` reads stdout for the bound URL
(`http://127.0.0.1:<actualPort>`) and the one-time Bearer token (labeled
`token:` / `토큰:` / `Bearer ` / JSON `"token"`). Please ensure `bridge/server.ts`
supports port `0`, honors `ASSIST_BRIDGE_CLI` and `ASSIST_BRIDGE_TIMEOUT_MS`,
and prints the actual bound `127.0.0.1:<port>` and one-time token on stdout.
