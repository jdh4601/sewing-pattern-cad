# Dev integration requests

Please share these exports with UI and QA when integrating agent/dev. No model changes required.

- point.ts exposes movePoint(doc, pointId, delta) and resetOffset(doc, pointId, axis), both returning a document.
- history.ts exposes createHistory(doc), doCommand(history, nextDocOrTransform), undo, redo, beginTransaction, commitTransaction and cancelTransaction. Read history.present. commands.ts exposes deletePoint(doc, pointId) returning a Result.
- snap.ts exposes snapCandidates(doc, evaluated, pointer, radiusMm, gridMm?, excludePointId?) in sheet mm.
- validate.ts exposes validatePiece(doc, evaluated, pieceId) returning a Result with a closed local vertex list or a GeometryError. piece.ts exposes buildPieceLoop with the same arguments for connectivity alone.

## Import, export and PDF integration

- format.ts exports serializeDocument(doc) returning a string. import.ts exports parseDocument(text) and loadDocument(textOrObject) returning Results. duplicate.ts exports duplicateDocument(doc).
- units.ts parseLength and compare.ts compareSegments return Results for input errors. Comparison values are first, second, difference in mm. recovery.ts exposes saveRecovery(storage, doc), loadRecovery(storage), MemoryRecoveryStorage and IndexedDBRecoveryStorage(indexedDB).
- Please add a redistributable Hangul TTF/OTF and license to the app assets and pass its bytes into PDF options as fontBytes. pdf-lib and fontkit are installed, but there is no bundled Korean font. Do not distribute a system font. I am implementing a local vector fallback for modern Hangul.
- Please consider widening the export error type for formula, font and PDF failures. The current writeDxf signature only allows GeometryError. checkExportReadiness(doc, evaluated, pieceIds) preserves detailed field errors while the writer reports an unresolved dependency as missing-reference with the specific message.
- pdf.ts exposes writeSinglePagePdf(doc, evaluated, {pieceIds, fontBytes?}) returning Promise<Result<Uint8Array, GeometryError>>. The same options apply to writeTiledA4Pdf. Use prepareExport from exportCheck.ts, then printBounds(result.value) and tileA4(bounds) for printable windows in document mm. Paper margins are 18 mm on the left and right and 20 mm on the top and bottom.

## UI adapter follow-up

The UI-requested setAxisLock, setPointCoordinate, findSnapTarget and validateDocumentPieces exports are available. deletePoint returns CommandError so the UI can distinguish referenced-point from missing-reference and show the blocking segmentId. Please use that type in the UI adapter.

## Task 23 (document version 2 migration) out-of-ownership edits

Per the integrator decision for Task 23 (`DOCUMENT_VERSION = 2`, `annotations` kept optional on `PatternDocument`, filled with `[]` on v1 → v2 migration and on serialization), the following files outside `src/core/**` were minimally updated on `agent/dev`:

- `src/model/document.ts`: bumped `DOCUMENT_VERSION` from `1` to `2` and updated the `annotations?` doc comment (kept optional).
- `src/model/samples.ts`: added `annotations: []` to `createSquareDocument()` so round-trip equality with `parseDocument(serializeDocument(doc))` passes.
- `src/components/FileMenu.test.tsx`: updated expected version `1` → `2` (lines 16 and 20 only).
- `tests/acceptance/file.test.ts`: updated expected migrated v1 load result (`version: 2, annotations: []`) and unsupported-version fixture (`version: 3`).

## Task 27 (`@anthropic-ai/sdk` transitive deps in worktree `node_modules`)

In this worktree, `node_modules/@anthropic-ai/sdk` (1.23.0) is present without its transitive dependencies from `package-lock.json` (`@opentelemetry/api`, `standardwebhooks`, `json-schema-to-ts`). `src/ai/assistClient.ts` imports error classes from `@anthropic-ai/sdk/core/error` and lazy-imports `@anthropic-ai/sdk` when constructing a real browser client (which also avoids bundling the SDK on initial load when AI Assist is off). Please ensure `npm ci` has been run on `main` before UI imports `createClaudeAssistClient` into the app bundle.

## Tasks 32–33 (local CLI bridge & browser client migration)

- `bridge/server.ts` exports `startBridge(options?)`, `createBridgeHandler(options?)`, `DEFAULT_BRIDGE_HOST`, `DEFAULT_BRIDGE_PORT`, `DEFAULT_TIMEOUT_MS`, `MAX_BODY_BYTES`, and `DEFAULT_ALLOWED_ORIGINS`. Runs directly with `node bridge/server.ts` (erasable TS, Node built-ins only).
- `src/ai/assistClient.ts` now exports `createBridgeAssistClient({ url, token, fetch? })`, `checkBridgeHealth({ url, token, fetch? })`, `DEFAULT_BRIDGE_URL`, `BridgeAssistErrorCode`, and `describeAssistRequest(context)` with zero `@anthropic-ai/sdk` usage (`src/ai/tools.ts` deleted).
- `src/core/assist/example.ts` exports `exampleRequestFor(selection, doc)` for Task 34's bubble hint.
- Temporary compatibility kept without touching UI/QA-owned files: `createClaudeAssistClient` (no-SDK deprecated shim) and legacy v0.2 union members on `AssistErrorCode` (`'no-key' | 'rate-limit' | 'network' | 'refusal'`) remain so `src/ui/coreAdapter.ts` (UI Task 34) and `tests/acceptance/assist/clarification-eval.test.ts` (QA Task 35) continue compiling. Please remove them in Task 36 once Tasks 34 and 35 are merged.
