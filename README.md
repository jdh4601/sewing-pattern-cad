# sewing-pattern-cad

**English** · [한국어](README.ko.md)

A browser-based CAD tool for drafting sewing patterns on the Mac. Body measurements drive formulas, and the corrections you make by hand are stored separately from those formulas. Change a size and your hand-tuned lines keep their adjustments instead of being redrawn from scratch.

![Circle part of the pattern with the pen, ask in plain words, preview and apply](docs/demo/area-edit.gif)

*Area-select editing: circle the hem side point, type "밑단 옆점을 5 mm 바깥으로" (move the hem side point 5 mm outward), preview, apply. [MP4](docs/demo/area-edit.mp4)*

> **Status: early development (v0.1).** The calculation and file-format core is implemented and tested. The editor UI is being built. Nothing has been verified yet in a real Safari/Chrome session, in an external DXF viewer, or on a physical printer. The bundled skirt is a **practice pattern** for checking calculations, not a validated block for sewing.

## Why

Pattern makers often draft one block and then adjust it by eye: a side seam pushed out 5 mm here, a hem curve smoothed there. In most tools those manual edits are lost or must be redone when the measurements change. sewing-pattern-cad keeps both:

- **Formula points** compute their position from measurements, e.g. hip line width = `(hip + ease) / 4`.
- **Corrections** are stored per point and per axis as an offset added to the formula result.
- Change the measurements and the formula re-evaluates while the correction stays.

| Step | Hip | Ease | Formula | Front correction | Front | Back |
|---|---:|---:|---:|---:|---:|---:|
| Open practice file | 960 | 80 | 260 | 0 | 260 | 260 |
| Move front side seam out | 960 | 80 | 260 | +5 | 265 | 260 |
| Duplicate, change hip | 1,000 | 80 | 270 | +5 | 275 | 270 |
| Reset correction | 1,000 | 80 | 270 | 0 | 270 | 270 |

All values are millimetres.

## Features (first version scope)

- Measurement table and formulas with variables, decimals, parentheses and `+ - * /`. Unknown names, circular references and division by zero are reported separately.
- Free points and formula points with per-axis correction, axis lock and reset, shown with distinct shapes (circle, diamond, correction mark) rather than colour alone.
- Lines and interpolating curves (chord-length cubic splines), with endpoint, midpoint and grid snapping. Connected lines share points by reference.
- Pattern pieces with outline, centre line and guide lines; open outlines and self-intersections are flagged and block finished exports.
- Curve length measurement and comparison of two seams.
- Undo/redo where one drag is one step; Mac trackpad pan and pinch zoom; Korean IME-safe shortcuts.
- Save and reopen an editable `.pattern.json` source file; browser auto-recovery of the last valid document.
- DXF export (R12 ASCII, millimetres, closed outlines, open guides, 100 mm check lines).
- PDF export at 1:1 on one page or tiled on A4 with 10 mm overlap, page numbers and alignment marks.
- Area-select natural-language editing (optional): circle part of the drawing with the pen, type a request such as "move the hem side point 5 mm outward", preview the change and apply it as one undo step. Ambiguous requests get a clarifying question.
- Everything runs locally in the browser. No account and no server. Measurement values are never sent anywhere; the optional assist sends only point names, roles and formula offsets to the Claude Code CLI on your own Mac.

Not in the first version: seam allowance, notches, darts, grading across sizes, DXF import, AAMA/ASTM garment formats, 3D fitting.

## Getting started

Requirements: Node.js 20.19 or later.

```bash
npm install
npm run dev      # start the editor at http://localhost:5173
npm run check    # typecheck, lint, tests and production build
```

### Natural-language editing (optional)

Requires the [Claude Code](https://claude.com/claude-code) CLI, signed in, and Node.js 22.18 or later.

```bash
npm run assist-bridge   # listens on 127.0.0.1:8787 and prints a one-time token
```

In the editor open the pen tool's settings, paste the token and press 연결 확인 (check connection). The bridge runs `claude -p` with no tools for each request; no API key is needed. See [bridge/README.md](bridge/README.md).

On macOS, `scripts/mac-app/make-mac-app.sh --dock` builds `~/Applications/sewing-pattern-cad.app` and adds it to the Dock. The app starts the editor and the bridge, then opens the editor in a Chrome app window with the token already filled in.

Other scripts: `npm run test`, `npm run typecheck`, `npm run lint`, `npm run build`.

## Accuracy targets

These are product goals and are not guaranteed until measured (see `docs/checks/`).

| Check | Target |
|---|---|
| Curve passes through its points | within 0.01 mm |
| Curve length vs. independent reference | within 0.1 mm |
| DXF polyline deviation from the curve | within 0.1 mm |
| Printed 100 mm check line at 100 % scale | 100 ± 0.5 mm |
| Edit-to-screen latency, 2 pieces / 100 points | p95 under 50 ms |

## Project layout

```
src/model/       shared document types (the .pattern.json contract)
src/core/        pure TypeScript: formulas, evaluation, splines, lengths,
                 snapping, history, validation, file format, recovery, DXF, PDF
src/components/  React editor components (SVG board, inspector, fields, export)
src/ui/          editor state, gestures, shortcuts, adapters to core
tests/           independent acceptance tests and reference implementations
fixtures/        practice skirt and performance documents
docs/checks/     performance, Mac and print verification records
PRD.md, PLAN.md  product requirements and development plan (Korean)
```

## File format

Editable sources are JSON files with the `.pattern.json` extension, tagged `"format": "sewing-pattern-cad"` and `"version": 1`. All lengths are millimetres; X grows right and Y grows down. Files with an unknown version are rejected without touching the open document.

## Credits

- The spline, formula parser and DXF writer re-implement behaviour studied from an earlier C++ pattern CAD (FT&CP1_PatternCAD). That source is not included in this repository.
- Korean labels in exported PDFs use [Pretendard](https://github.com/orioncactus/pretendard), licensed under the SIL Open Font License 1.1.

## License

Not chosen yet. Until a license is added, all rights are reserved by the author.
