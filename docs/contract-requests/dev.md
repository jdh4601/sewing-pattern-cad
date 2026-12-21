# Dev integration requests

Please share these exports with UI and QA when integrating agent/dev. No model changes required.

- point.ts exposes movePoint(doc, pointId, delta) and resetOffset(doc, pointId, axis), both returning a document.
- history.ts exposes createHistory(doc), doCommand(history, nextDocOrTransform), undo, redo, beginTransaction, commitTransaction and cancelTransaction. Read history.present. commands.ts exposes deletePoint(doc, pointId) returning a Result.
- snap.ts exposes snapCandidates(doc, evaluated, pointer, radiusMm, gridMm?, excludePointId?) in sheet mm.
- validate.ts exposes validatePiece(doc, evaluated, pieceId) returning a Result with a closed local vertex list or a GeometryError. piece.ts exposes buildPieceLoop with the same arguments for connectivity alone.
