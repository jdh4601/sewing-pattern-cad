import type { AssistCommand, AssistRejection, LassoPath } from '../../../src/core/assist/types';
import type { PatternDocument, PatternPoint } from '../../../src/model/document';
import skirt from '../../../fixtures/skirt.pattern.json';
import evalFixture from '../../../fixtures/assist-eval.json';

export interface EvalPrecondition {
  pointOffsets?: readonly { pointId: string; axis: 'x' | 'y'; offset: number }[];
  axisLocks?: readonly { pointId: string; axis: 'x' | 'y'; locked: boolean }[];
}

export interface ClarificationTurn {
  question: string;
  options: readonly { label: string; elementId?: string }[];
  answer: string;
}

export interface AssistEvalCase {
  id: string;
  category: 'clear' | 'ambiguous' | 'impossible';
  title: string;
  request: string;
  lasso: LassoPath;
  expectedTargetIds: readonly string[];
  expectedOutcome: 'commands' | 'question' | 'cannot';
  precondition?: EvalPrecondition;
  expectedCommands?: readonly AssistCommand[];
  expectedSummary?: string;
  expectedPointAfter?: { pointId: string; x: number; y: number };
  ambiguityReason?: string;
  clarificationScript?: readonly ClarificationTurn[];
  resolvedCommands?: readonly AssistCommand[];
  resolvedSummary?: string;
  expectedRejectionCode?: AssistRejection['code'];
  attemptedCommand?: AssistCommand;
  expectedReason?: string;
}

export interface AssistEvalSuite {
  version: number;
  fixture: string;
  counts: { total: number; clear: number; ambiguous: number; impossible: number };
  cases: readonly AssistEvalCase[];
}

export function loadEvalSuite(): AssistEvalSuite {
  return structuredClone(evalFixture) as unknown as AssistEvalSuite;
}

export function loadPracticeSkirt(): PatternDocument {
  return structuredClone(skirt) as unknown as PatternDocument;
}

function updatePointAxis(
  point: PatternPoint,
  axis: 'x' | 'y',
  patch: { offset?: number; locked?: boolean },
): PatternPoint {
  const coord = point[axis];
  if (coord.kind !== 'formula') return point;
  return { ...point, [axis]: { ...coord, ...patch } };
}

export function applyPrecondition(doc: PatternDocument, pre?: EvalPrecondition): PatternDocument {
  if (!pre) return doc;
  let points = doc.points.slice();
  for (const item of pre.pointOffsets ?? []) {
    points = points.map((p) => (p.id === item.pointId ? updatePointAxis(p, item.axis, { offset: item.offset }) : p));
  }
  for (const item of pre.axisLocks ?? []) {
    points = points.map((p) => (p.id === item.pointId ? updatePointAxis(p, item.axis, { locked: item.locked }) : p));
  }
  return { ...doc, points };
}
