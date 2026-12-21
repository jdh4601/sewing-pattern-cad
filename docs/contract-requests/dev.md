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
