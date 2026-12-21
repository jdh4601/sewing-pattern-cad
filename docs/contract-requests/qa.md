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
