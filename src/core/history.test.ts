import { createSquareDocument } from '../model/samples';
import { createHistory, beginTransaction, commitTransaction, cancelTransaction, doCommand, redo, undo } from './history';
import { deletePoint } from './commands';
import { movePoint } from './point';

it('groups previews, rolls back cancellation including redo, and forks on a new edit', () => {
  const doc = createSquareDocument();
  const drag = (d: typeof doc) => movePoint(d,'p1',{x:5,y:0});
  const history = createHistory(doc);
  const preview = doCommand(doCommand(beginTransaction(history),drag),drag);
  expect(preview.past.length).toBe(0);
  const done = commitTransaction(preview);
  expect(done.past.length).toBe(1);
  expect(done.present.points[0]?.x).toEqual({kind:'free',value:10});
  const back = undo(done);
  expect(back.present).toBe(doc);
  expect(redo(cancelTransaction(doCommand(beginTransaction(back),drag))).present).toBe(done.present);
  expect(doCommand(back,drag).future.length).toBe(0);
  expect(history.present).toBe(doc);
});

it('protects references and supports undo of successful deletions', () => {
  const doc = createSquareDocument();
  expect(deletePoint(doc,'p1')).toMatchObject({ok:false,error:{code:'referenced-point'}});
  doc.segments = [];
  const deletion = deletePoint(doc,'p1');
  if (!deletion.ok) throw Error(deletion.error.message);
  expect(deletion.value.points.length).toBe(3);
  expect(undo(doCommand(createHistory(doc),deletion.value)).present).toBe(doc);
});
