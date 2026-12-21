import type { Coordinate, Id, PatternDocument, PatternPoint, Vec2 } from '../model/document';

function updatePoint(doc: PatternDocument, id: Id, edit: (point: PatternPoint) => PatternPoint) {
  const index = doc.points.findIndex(point => point.id === id);
  const point = doc.points[index];
  if (!point) return doc;
  const changed = edit(point);
  if (changed.x === point.x && changed.y === point.y) return doc;
  const points = doc.points.slice();
  points[index] = changed;
  return { ...doc, points };
}

function shift(axis: Coordinate, delta: number): Coordinate {
  if (!delta || !Number.isFinite(delta)) return axis;
  if (axis.kind === 'free') return { ...axis, value: axis.value + delta };
  return axis.locked ? axis : { ...axis, offset: axis.offset + delta };
}

export function movePoint(doc: PatternDocument, pointId: Id, delta: Vec2): PatternDocument {
  return updatePoint(doc, pointId, point => ({
    ...point, x: shift(point.x, delta.x), y: shift(point.y, delta.y),
  }));
}

export function resetOffset(doc: PatternDocument, pointId: Id, axis: 'x' | 'y'): PatternDocument {
  return updatePoint(doc, pointId, point => {
    const coordinate = point[axis];
    if (coordinate.kind === 'free' || coordinate.locked || coordinate.offset === 0) return point;
    return { ...point, [axis]: { ...coordinate, offset: 0 } };
  });
}

export function setAxisLock(doc: PatternDocument, pointId: Id, axis: 'x' | 'y', locked: boolean): PatternDocument {
  return updatePoint(doc, pointId, point => {
    const coordinate = point[axis];
    if (coordinate.kind === 'free' || coordinate.locked === locked) return point;
    return { ...point, [axis]: { ...coordinate, locked } };
  });
}

/** Explicit coordinate replacement, separate from dragging or clearing a correction. */
export function setPointCoordinate(
  doc: PatternDocument, pointId: Id, axis: 'x' | 'y', coordinate: Coordinate,
): PatternDocument {
  return updatePoint(doc, pointId, point => ({ ...point, [axis]: coordinate }));
}
