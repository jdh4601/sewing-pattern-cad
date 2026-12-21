import type { Coordinate, Id, PatternDocument, Vec2 } from '../../model/document';

function applyAxisDelta(coord: Coordinate, delta: number): Coordinate {
  if (coord.kind === 'free') {
    return { ...coord, value: Math.round((coord.value + delta) * 1000) / 1000 };
  }
  if (coord.locked) {
    return coord;
  }
  return { ...coord, offset: Math.round((coord.offset + delta) * 1000) / 1000 };
}

export function movePointWorkaround(
  doc: PatternDocument,
  pointId: Id,
  delta: Vec2,
): PatternDocument {
  return {
    ...doc,
    points: doc.points.map((point) => {
      if (point.id !== pointId) return point;
      return {
        ...point,
        x: applyAxisDelta(point.x, delta.x),
        y: applyAxisDelta(point.y, delta.y),
      };
    }),
  };
}

export function resetOffsetWorkaround(
  doc: PatternDocument,
  pointId: Id,
  axis: 'x' | 'y',
): PatternDocument {
  return {
    ...doc,
    points: doc.points.map((point) => {
      if (point.id !== pointId) return point;
      const coord = point[axis];
      if (coord.kind !== 'formula') return point;
      return { ...point, [axis]: { ...coord, offset: 0 } };
    }),
  };
}

export function setAxisLockWorkaround(
  doc: PatternDocument,
  pointId: Id,
  axis: 'x' | 'y',
  locked: boolean,
): PatternDocument {
  return {
    ...doc,
    points: doc.points.map((point) => {
      if (point.id !== pointId) return point;
      const coord = point[axis];
      if (coord.kind !== 'formula') return point;
      return { ...point, [axis]: { ...coord, locked } };
    }),
  };
}

export function setPointCoordinateWorkaround(
  doc: PatternDocument,
  pointId: Id,
  axis: 'x' | 'y',
  coordinate: Coordinate,
): PatternDocument {
  return {
    ...doc,
    points: doc.points.map((point) =>
      point.id === pointId ? { ...point, [axis]: coordinate } : point,
    ),
  };
}
