# UI brief (Gemini 4 Neon) — branch `agent/ui`, owns `src/App.tsx`, `src/components/**`, `src/ui/**`

You build the editor screens in React + SVG. Never compute geometry in components: call `src/core` functions. Until Dev implements a function it throws `NotImplementedError`; build against the signature and use small fake data in your own tests/storybook-like fixtures under `src/ui/fixtures/`.

Layout (PLAN §2): top bar (new, practice pattern, open/save, undo/redo, export, save state) · left (pieces, guide toggle, dimension table) · centre board (rulers, grid, axes; select/zoom points, lines, curves; dashed previous outline while dragging) · right inspector (X/Y formula, offset, result, line length, piece name, errors) · bottom status (coordinates, unit, snap target, length difference, tool hint).

State: one `useReducer` store in `src/ui/state/` holding the `PatternDocument`, selection, viewport, tool. Document changes go through core commands (`history.ts` once Dev lands it).

Work in this order; `npm run check` before each commit; print a STATUS line per task.

| Task | Files | Done when |
|---|---|---|
| 01 | `App.tsx`, `components/Board.tsx`, `components/Rulers.tsx`, `ui/state/*` | The 100 mm square (`createSquareDocument`) shows on a mm grid with rulers; viewBox in mm so geometry is resolution-independent (Retina). |
| 02 | `components/Fields.tsx` | Dimension and variable table; inline errors per field with Korean messages for each `FormulaErrorCode`; Korean IME: do not commit on Enter while `isComposing`. |
| 03 | `components/Inspector.tsx`, `ui/drag.ts` | Drag a point → `movePoint`; inspector shows `수식값 260 · 보정 +5 · 결과 265 mm`; free = circle, formula = diamond, corrected = extra mark. |
| 04–05 | `components/Curve.tsx`, Inspector length | Render splines; selected curve shows length; duplicate-point error marker. |
| 06 | `components/Download.tsx` | Download DXF of the current piece. |
| 07 | `ui/viewport.ts`, `ui/gestures.ts` | Two-finger pan, pinch zoom around the pointer (`wheel` with `ctrlKey` on Mac), mouse + on-screen buttons; browser default outside the board; rulers stay aligned with the pointer. |
| 08 | `components/Toolbar.tsx`, Board tools | Place points numerically, draw lines and curves, snap feedback; distinguish "align" from "connect (share point)". |
| 09 | `ui/shortcuts.ts` | ⌘Z, ⇧⌘Z, Esc, arrow nudge; text inputs keep their own editing keys; nothing fires during IME composition. |
| 10–12 | `components/Pieces.tsx`, `components/Measure.tsx` | Piece list, centre/guide roles, error markers that jump to the location, mm/cm toggle, duplicate document, two-segment length comparison, highlight changed piece. |
| 13–14 | `components/FileMenu.tsx`, `components/RecoveryDialog.tsx` | Open/save `.pattern.json` (File System Access API where available, download fallback for Safari), recovery prompt, save failure banner. |
| 15–18 | `components/Export.tsx`, `components/PrintHelp.tsx` | DXF/PDF export dialog with blocked-export reasons; printing guide (print at 100 %, measure the 100 mm lines). |
| 21 | `components/Welcome.tsx` | First-run guide that walks through the PRD §2 scenario. |

Accessibility: every control has a Korean label; state never relies on colour alone.
