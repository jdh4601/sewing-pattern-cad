import { expect, it } from 'vitest';
import { createSquareDocument } from '../../src/model/samples';
import { commands, history, point } from './coreContracts';

it.skipIf(!point)('moves the free axis while preserving a locked formula and its prior correction', () => {
  if (!point) throw new Error('Missing point operations');
  const document = createSquareDocument();
  const original = document.points[0];
  if (!original) throw new Error('Missing square vertex');
  original.x = { kind: 'formula', expression: '7 * 3', offset: -4, locked: true };
  const moved = point.movePoint(document, original.id, { x: 9, y: 11 });
  expect(moved.points[0]).toMatchObject({
    x: { kind: 'formula', expression: '7 * 3', offset: -4, locked: true },
    y: { kind: 'free', value: 11 },
  });
  expect(document.points[0]?.y).toEqual({ kind: 'free', value: 0 });
});

it.skipIf(!point || !history)('undoes and redoes a multi-update drag in a single step', () => {
  if (!point || !history) throw new Error('Missing drag operations');
  const document = createSquareDocument();
  const move = point.movePoint;
  const session = history.beginTransaction(history.createHistory(document));
  const first = history.doCommand(session, (doc) => move(doc, 'p1', { x: 4, y: 8 }));
  const second = history.doCommand(first, (doc) => move(doc, 'p1', { x: 5, y: 3 }));
  const committed = history.commitTransaction(second);
  expect(committed.present.points[0]).toMatchObject({
    x: { kind: 'free', value: 9 }, y: { kind: 'free', value: 11 },
  });
  const undone = history.undo(committed);
  expect(undone.present).toEqual(document);
  expect(history.redo(undone).present).toEqual(committed.present);
});

it.skipIf(!point || !history)('cancels a drag without consuming the previous undo entry', () => {
  if (!point || !history) throw new Error('Missing drag operations');
  const document = createSquareDocument();
  const move = point.movePoint;
  const before = history.doCommand(history.createHistory(document), (doc) => move(doc, 'p1', { x: 2, y: 3 }));
  const active = history.beginTransaction(before);
  const dragged = history.doCommand(active, (doc) => move(doc, 'p1', { x: 12, y: -8 }));
  expect(dragged.present).not.toEqual(before.present);
  const canceled = history.cancelTransaction(dragged);
  expect(canceled.present).toEqual(before.present);
  expect(history.redo(canceled).present).toEqual(before.present);
  expect(history.undo(canceled).present).toEqual(document);
});

it.skipIf(!commands)('refuses to delete a referenced point and preserves all its connections', () => {
  if (!commands) throw new Error('Missing delete operation');
  const document = createSquareDocument();
  const snapshot = structuredClone(document);
  expect(commands.deletePoint(document, 'p1')).toMatchObject({
    ok: false, error: { code: 'referenced-point', segmentId: expect.stringMatching(/^(s1|s4)$/) },
  });
  expect(document).toEqual(snapshot);
});
