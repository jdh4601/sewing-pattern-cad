# UI Contract Requests (agent/ui)

All requested `src/core/*` exports have been delivered on `main` and wired directly into `src/ui/coreAdapter.ts` (all local `src/ui/workarounds/` modules removed):

- `src/core/point.ts`: `movePoint`, `resetOffset`, `setAxisLock`, `setPointCoordinate` — wired
- `src/core/snap.ts`: `findSnapTarget` — wired
- `src/core/history.ts` & `src/core/commands.ts`: `createHistory`, `doCommand`, `beginTransaction`, `commitTransaction`, `cancelTransaction`, `undo`, `redo`, `deletePoint` (`CommandError`) — wired
- `src/core/validate.ts`, `units.ts`, `duplicate.ts`, `compare.ts`: `validateDocumentPieces`, `formatLength`, `parseLength`, `duplicateDocument`, `compareSegments` — wired
- `src/core/format.ts`, `import.ts`, `recovery.ts`: `serializeDocument`, `parseDocument`, `IndexedDBRecoveryStorage`, `saveRecovery`, `loadRecovery` — wired
- `src/core/dxf.ts`, `exportCheck.ts`, `pdf.ts`: `writeDxf`, `checkExportReadiness`, `writeSinglePagePdf`, `writeTiledA4Pdf` — wired

## Integrator Note (index.html favicon)
- Added an inline SVG `data:image/svg+xml` `<link rel="icon">` tag to `index.html` per integrator approval to eliminate the browser `/favicon.ico` 404 without adding extra network requests.
