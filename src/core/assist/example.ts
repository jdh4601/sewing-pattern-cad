import type { PatternDocument, PatternPoint } from '../../model/document';
import { AssistElementKind, type LassoSelection } from './types';

function objectParticle(word: string): '을' | '를' {
  const last = word.trim().at(-1);
  if (!last) return '을';
  const code = last.charCodeAt(0);
  if (code >= 0xac00 && code <= 0xd7a3) {
    return (code - 0xac00) % 28 !== 0 ? '을' : '를';
  }
  return '을';
}

function shortPieceLabel(pieceName: string): string {
  const firstWord = pieceName.trim().split(/\s+/)[0];
  return firstWord || pieceName.trim();
}

function shortPointLabel(point: PatternPoint, doc: PatternDocument): string {
  const raw = point.label?.trim();
  if (!raw) return '이 점';
  const piece = doc.pieces.find(p => p.id === point.pieceId);
  if (!piece) return raw;
  const fullPrefix = `${piece.name.trim()} `;
  if (raw.startsWith(fullPrefix) && raw.length > fullPrefix.length) {
    return raw.slice(fullPrefix.length);
  }
  const shortPrefix = `${shortPieceLabel(piece.name)} `;
  if (raw.startsWith(shortPrefix) && raw.length > shortPrefix.length) {
    return raw.slice(shortPrefix.length);
  }
  return raw;
}

function exampleForPoint(point: PatternPoint, doc: PatternDocument): string {
  const name = shortPointLabel(point, doc);
  const particle = objectParticle(name);
  const xLocked = point.x.kind === 'formula' && point.x.locked;
  const yLocked = point.y.kind === 'formula' && point.y.locked;

  if (xLocked && yLocked) return `${name} X축 잠금을 풀어줘`;
  if (xLocked) return `${name}${particle} 5 mm 아래로`;
  return `${name}${particle} 5 mm 바깥으로`;
}

/**
 * Task 33 (PRD §7.3): returns one short Korean example request fitting the selected elements,
 * shown below the bubble input so the user can tap to fill it.
 */
export function exampleRequestFor(selection: LassoSelection, doc: PatternDocument): string {
  const pointTargets = selection.targets.filter(el => el.kind === AssistElementKind.Point);
  if (pointTargets.length > 0) {
    const resolvedPoints = pointTargets
      .map(el => doc.points.find(p => p.id === el.id))
      .filter((p): p is PatternPoint => p !== undefined);
    const preferred =
      resolvedPoints.find(p => !(p.x.kind === 'formula' && p.x.locked)) ?? resolvedPoints[0];
    if (preferred) return exampleForPoint(preferred, doc);
  }

  const segTarget = selection.targets.find(el => el.kind === AssistElementKind.Segment);
  if (segTarget) {
    const otherPiece = doc.pieces.find(p => p.id !== segTarget.pieceId);
    if (otherPiece) {
      return `${shortPieceLabel(otherPiece.name)} 옆선 길이에 맞춰줘`;
    }
    return '이 선을 5 mm 바깥으로';
  }

  if (selection.nearestSuggestion) {
    return '가장 가까운 선을 5 mm 바깥으로';
  }

  return '이 점을 5 mm 바깥으로';
}
