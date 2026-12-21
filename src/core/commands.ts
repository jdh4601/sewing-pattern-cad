import type { Id, PatternDocument, Result } from '../model/document';

export { movePoint, resetOffset } from './point';

export interface CommandError {
  code: 'referenced-point' | 'missing-reference';
  message: string;
  segmentId?: Id;
}

export function deletePoint(doc: PatternDocument, pointId: Id): Result<PatternDocument, CommandError> {
  const segment = doc.segments.find(s => s.pointIds.includes(pointId));
  if (segment) return {
    ok: false, error: { code: 'referenced-point', segmentId: segment.id, message: '선에 연결된 점은 삭제할 수 없습니다.' },
  };
  const points = doc.points.filter(p => p.id !== pointId);
  if (points.length === doc.points.length) return {
    ok: false, error: { code: 'missing-reference', message: '점을 찾을 수 없습니다.' },
  };
  return { ok: true, value: { ...doc, points } };
}
