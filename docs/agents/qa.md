# QA brief (Sol) — branch `agent/qa`, owns `tests/**`, `fixtures/**`, `docs/checks/**`

You are the independent verifier. PLAN.md requires reference values and readers that do **not** share code with the implementation: never import from `src/core` inside your oracles (`tests/support/**`). Acceptance tests import `src/core` only as the system under test.

Your tests may fail with `NotImplementedError` until Dev lands the module; every other failure on your branch must be a real bug, which you record in `docs/checks/bugs.md` (task, steps, expected, actual, file:line if known).

Work in this order; `npm run check` before each commit (NotImplemented failures allowed); STATUS line per task.

| Wave | Files | Content |
|---|---|---|
| 1 | `fixtures/skirt.pattern.json` | Practice elastic skirt, front and back half pieces sharing the `src/model/document.ts` shape: dimensions 엉덩이둘레 960, 전체여유량 80; variable 엉덩이선폭 = (엉덩이둘레 + 전체여유량) / 4; centre line, side seam with a formula point at the hip line, curved hem (spline), `meta.practiceOnly = true`. |
| 1 | `tests/acceptance/scenario.test.ts` | PRD §2 table end to end: 260 → front +5 → 265 → copy, hip 1000 → 275/270 → serialize/parse → 275/270 → reset → 270 → undo → 275; original formulas unchanged. |
| 1 | `tests/acceptance/formula.test.ts` | Valid grammar, decimals, parentheses, Hangul names; each error code incl. position; comparison operators rejected. |
| 2 | `tests/support/referenceSpline.ts`, `tests/acceptance/curve.test.ts` | Symmetric, asymmetric, uneven-spacing, duplicate-point samples; pass-through ≤ 0.01 mm; length vs. your own high-precision integration (e.g. composite Simpson with 10⁵+ samples) ≤ 0.1 mm; flatten deviation ≤ 0.1 mm via dense sampling. |
| 2 | `tests/support/dxfReader.ts`, `tests/acceptance/dxf.test.ts` | Your own minimal DXF parser: units, layers, polyline closed flag, vertex coords; 100 mm check line within 0.01 mm; asymmetric curve detects axis flip/mirroring; piece count and spacing (task 15). |
| 3 | `tests/acceptance/piece.test.ts`, `editing.test.ts` | Closed, broken, self-intersecting outlines, open guides; undo/redo per drag, locked axis, referenced-point delete refused. |
| 4 | `tests/acceptance/file.test.ts`, `recovery.test.ts`, `pdf.test.ts` | Unknown version rejected without losing current doc; corrupted file; quota failure; PDF page size and 100 mm lines in PDF units (1 mm = 72/25.4 pt); A4 tiles cover everything with 10 mm overlap. |
| 5 | `tests/perf/edit.perf.test.ts`, `docs/checks/perf.md`, `docs/checks/mac-check.md`, `docs/checks/print-check.md` | 2 pieces / 100 points, ≥ 100 edits, p95 of evaluate+render-model time; manual Mac checklists for Safari and Chrome (to be executed by the human) with fields for machine, macOS, browser version, result. |

When the integrator says "review main", run the full suite on a `git merge main` of your branch and report new failures in `docs/checks/bugs.md`.
