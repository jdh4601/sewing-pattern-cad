# QA contract requests

## Core modules on the QA branch (03, 09–11, 13–15)

The editing, history, duplication, import, recovery and outline tests use the
public signatures from the Dev branch. They activate when the respective
modules merge. The QA scenario was also run with those modules from the Dev
worktree, exercising the full PRD §2 sequence. The selected-piece DXF spacing
test requires Task 15.

## PDF and tiled export (16–17)

The Dev branch published the single-page and tiled writer and the printable
tile bounds. QA now exercises these exports, measures the resulting PDF page
sizes and 100 mm lines, and reconstructs the printed A4 clipping windows to
verify overlap and curve continuity.
