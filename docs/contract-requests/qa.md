# QA contract requests

## Core modules on the QA branch (03, 09–11, 13–15)

The editing, history, duplication, import, recovery and outline tests use the
public signatures from the Dev branch. They activate when the respective
modules merge. The QA scenario was also run with those modules from the Dev
worktree, exercising the full PRD §2 sequence. The selected-piece DXF spacing
test requires Task 15.

## PDF and tiled export (16–17)

Please publish the PDF writer and the printable tile bounds in document
coordinates. QA needs the single-page and A4 export calls to inspect page size
and the 100 mm check lines, as well as the logical printable rectangles to
check 10 mm overlap on both axes. The PDF geometry reader is calibrated
against a sample PDF with known coordinates and graphics transformations.
