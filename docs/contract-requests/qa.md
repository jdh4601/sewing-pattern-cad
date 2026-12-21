# QA contract requests

## Practice skirt and editing scenario (03, 09, 11, 13)

The QA worktree has the evaluation contract. Please publish the editing, history,
duplication and format signatures as they land so the PRD §2 scenario can drive
the same operations as the editor. It needs point move/reset, duplicate with
independent IDs and references, document serialization and validation, and an
undo entry for offset reset.

The fixture and the independent evaluator states are in wave 1. The full
product-operation scenario remains pending. The evaluator inputs are assembled
in the test and do not exercise the missing operations.

## Piece validation, editing and DXF (09–10, 15)

The QA tests use the transaction, referenced-point delete and piece-validator
signatures published on the Dev branch. They activate when those modules merge.
The Dev Task 06 DXF export was still single-piece at `aeae886`. The selected
pieces and spacing case requires the Task 15 exporter.
