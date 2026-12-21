# UI Contract Requests (agent/ui)

The UI layer calls `src/core` through `src/ui/coreAdapter.ts`. While Dev implements core modules in `agent/dev`, UI maintains local workarounds under `src/ui/workarounds/` matching the planned signatures below so `agent/ui` compiles and passes `npm run check` independently.

## 1. `src/core/point.ts` (Task 03)
- `movePoint(doc: PatternDocument, pointId: Id, delta: Vec2): PatternDocument`
- `resetOffset(doc: PatternDocument, pointId: Id, axis: 'x' | 'y'): PatternDocument`
- `setAxisLock(doc: PatternDocument, pointId: Id, axis: 'x' | 'y', locked: boolean): PatternDocument`
- `setPointCoordinate(doc: PatternDocument, pointId: Id, axis: 'x' | 'y', coordinate: Coordinate): PatternDocument`

## 2. `src/core/snap.ts` (Task 08)
- `findSnapTarget(doc: PatternDocument, evaluated: EvaluatedDocument, cursorDoc: Vec2, options: { radiusMm: number; gridStepMm: number; enableEndpoint: boolean; enableMidpoint: boolean; enableGrid: boolean; excludePointId?: Id; pieceId?: Id }): SnapTarget | null`

## 3. `src/core/history.ts` & `src/core/commands.ts` (Task 09)
- Immutable undo/redo stack with drag transaction (`begin`, `update`, `commit`, `cancel`) so one drag = one undo step.
- `deletePoint(doc: PatternDocument, pointId: Id): Result<PatternDocument, GeometryError>` returning an error when referenced by any segment.

## 4. `src/core/piece.ts`, `validate.ts`, `units.ts`, `duplicate.ts`, `compare.ts` (Tasks 10–12)
- `validateDocumentPieces(doc: PatternDocument, evaluated: EvaluatedDocument): DocumentError[]` (detects open outlines with gap `at`, self-intersections with intersection `at`; guides may be open).
- `formatLength(mm: number, unit: DisplayUnit): string` & `parseLength(input: string, unit: DisplayUnit): number | null`.
- `duplicateDocument(doc: PatternDocument): PatternDocument` (fresh IDs, preserves formulas & offsets).
- `compareSegments(doc: PatternDocument, evaluated: EvaluatedDocument, segA: Id, segB: Id): { lengthA: number; lengthB: number; diff: number } | null`.

## 5. `src/core/format.ts`, `import.ts`, `recovery.ts` (Tasks 13–14)
- `serializeDocument(doc: PatternDocument): string`
- `parseDocument(json: string): Result<PatternDocument, { code: string; message: string }>` (rejects unknown version or invalid schema without partial state).
- `RecoveryStorage` interface & IndexedDB adapter returning `Result`.

## 6. `src/core/exportCheck.ts`, `pdf.ts`, `tiles.ts`, `marks.ts` (Tasks 15–18)
- `checkExportReadiness(doc: PatternDocument, evaluated: EvaluatedDocument, pieceIds: readonly Id[]): { ok: boolean; reasons: ExportBlockReason[] }`
- `writeSinglePagePdf(...)` and `writeTiledA4Pdf(...)` returning `Promise<Result<Uint8Array, GeometryError>>`.
