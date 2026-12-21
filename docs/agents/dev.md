# Dev brief (GPT Astra) — branch `agent/dev`, owns `src/core/**`

You implement the pure calculation and file-format layer. No React, no DOM, except `recovery.ts`, which talks to storage through an injected interface so tests can run without IndexedDB.

Work in this order. Each line is one or more commits; run `npm run check` before each commit and print a STATUS line after each task.

| Task | Files (in `src/core/`) | Done when |
|---|---|---|
| 02 | `formula.ts`, `evaluate.ts` | Grammar in `formula.ts` doc comment. `(엉덩이둘레 + 전체여유량) / 4` with 960, 80 → 260. Distinct errors: syntax (with position), unknown-name, cycle (variables referencing each other), division-by-zero, non-finite. Identifiers allow Hangul. `evaluateDocument` collects errors per field and keeps evaluating unaffected fields. |
| 03 | `point.ts` | `movePoint(doc, pointId, delta)` returns a new document: free axes change value, formula axes change only `offset`, locked axes do not move. `resetOffset(doc, pointId, axis)`. Shared point ids mean connected segments update automatically. Test the 260 → +5 → 265 → hip 1000 → 275 → reset → 270 chain. |
| 04 | `spline.ts`, `solve.ts` | Chord-length interpolating cubic spline (port the idea of `reference/.../TBSpline.cpp` 151–423, write your own 2D tridiagonal solver in `solve.ts`). Passes through every input point within 0.01 mm. 2 points → straight Bézier. Consecutive duplicates → `duplicate-point` error. |
| 05 | `length.ts`, `flatten.ts` | Arc length via adaptive Gauss–Legendre to 0.001 mm. Flattening with max deviation ≤ 0.1 mm, end points included, independent of zoom. |
| 06 | `dxf.ts` | One piece → ASCII DXF R12: HEADER with `$INSUNITS` 4 and `$MEASUREMENT` 1, outline as closed POLYLINE (70 = 1), guides open, Y negated, optional 100 mm check lines on their own layer. |
| 08 | `snap.ts`, `geometry.ts` | Endpoint, midpoint and grid snap candidates with distances in mm; caller passes a screen-derived radius in mm. |
| 09 | `history.ts`, `commands.ts` | Immutable command history (do/undo/redo), one drag = one entry (begin/commit/cancel transaction). Deleting a point referenced by a segment returns an error instead of deleting. |
| 10 | `piece.ts`, `validate.ts` | Build a piece loop from outline steps; detect open outline (with gap location) and self-intersection (with location). Guides may be open. |
| 11 | `units.ts`, `duplicate.ts` | mm ↔ cm formatting/parsing for display only; `duplicateDocument` with fresh ids; `loadDocument(json)` for `fixtures/skirt.pattern.json` shape. |
| 12 | `compare.ts` | Length of any segment (line or spline) and difference of two segments. |
| 13 | `format.ts`, `import.ts` | Serialize to `.pattern.json` (stable key order, version). Parse with schema validation; unknown version or broken file → error result, never a partial document. |
| 14 | `recovery.ts` | Autosave last *valid* document through a `RecoveryStorage` interface (IndexedDB adapter + in-memory test double). Report quota/write failures as results. |
| 15 | `dxf.ts`, `exportCheck.ts` | Multiple pieces with placement; block export when a selected piece has open outline / self-intersection / formula errors. |
| 16–17 | `pdf.ts`, `tiles.ts`, `marks.ts` | 1:1 single-page PDF and A4 tiling with 10 mm overlap, page numbers, alignment marks. Korean labels need a font: if `pdf-lib` and a font are not usable offline, file a contract request and implement geometry (`tiles.ts`, `marks.ts`) first. |
| 19 | perf fixes | When QA reports p95 > 50 ms, profile and fix the bottleneck. |

Port behaviour, not code: the C++ uses VCL and a missing `TMatrix.h`. Do not copy comparison operators from `TEquationSolver.cpp` (PLAN §3).
