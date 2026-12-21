import { expect, it } from 'vitest';
import { deletePoint } from '../../src/core/commands';
import { beginTransaction, cancelTransaction, commitTransaction, createHistory, doCommand, redo, undo } from '../../src/core/history';
import { movePoint } from '../../src/core/point';
import { createSquareDocument } from '../../src/model/samples';

it('moves the free axis while preserving a locked formula and its prior correction', () => {
  const document = createSquareDocument();
  const original = document.points[0];
  if (!original) throw new Error('Missing square vertex');
  original.x = { kind: 'formula', expression: '7 * 3', offset: -4, locked: true };
  const moved = movePoint(document, original.id, { x: 9, y: 11 });
  expect(moved.points[0]).toMatchObject({
    x: { kind: 'formula', expression: '7 * 3', offset: -4, locked: true },
    y: { kind: 'free', value: 11 },
  });
  expect(document.points[0]?.y).toEqual({ kind: 'free', value: 0 });
});

it('undoes and redoes a multi-update drag in a single step', () => {
  const document = createSquareDocument();
  const session = beginTransaction(createHistory(document));
  const first = doCommand(session, (doc) => movePoint(doc, 'p1', { x: 4, y: 8 }));
  const second = doCommand(first, (doc) => movePoint(doc, 'p1', { x: 5, y: 3 }));
  const committed = commitTransaction(second);
  expect(committed.present.points[0]).toMatchObject({
    x: { kind: 'free', value: 9 }, y: { kind: 'free', value: 11 },
  });
  const undone = undo(committed);
  expect(undone.present).toEqual(document);
  expect(redo(undone).present).toEqual(committed.present);
});

it('cancels a drag without consuming the previous undo entry', () => {
  const document = createSquareDocument();
  const before = doCommand(createHistory(document), (doc) => movePoint(doc, 'p1', { x: 2, y: 3 }));
  const active = beginTransaction(before);
  const dragged = doCommand(active, (doc) => movePoint(doc, 'p1', { x: 12, y: -8 }));
  expect(dragged.present).not.toEqual(before.present);
  const canceled = cancelTransaction(dragged);
  expect(canceled.present).toEqual(before.present);
  expect(redo(canceled).present).toEqual(before.present);
  expect(undo(canceled).present).toEqual(document);
});

it('refuses to delete a referenced point and preserves all its connections', () => {
  const document = createSquareDocument();
  const snapshot = structuredClone(document);
  expect(deletePoint(document, 'p1')).toMatchObject({
    ok: false, error: { code: 'referenced-point', segmentId: expect.stringMatching(/^(s1|s4)$/) },
  });
  expect(document).toEqual(snapshot);
});
