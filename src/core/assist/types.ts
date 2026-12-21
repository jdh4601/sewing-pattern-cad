import type { Id, Vec2 } from '../../model/document';

/**
 * Shared contract for area-select natural-language editing (PRD §7, PLAN §9).
 * Owned by the integrator; Dev implements the functions, UI and QA code against them.
 */

/** Freehand circle in sheet mm (piece placement applied), closed implicitly. */
export type LassoPath = readonly Vec2[];

export const AssistElementKind = { Point: 'point', Segment: 'segment' } as const;
export type AssistElementKind = (typeof AssistElementKind)[keyof typeof AssistElementKind];

/** An element the request may change (inside the circle) or only refer to (outside). */
export interface AssistElement {
  kind: AssistElementKind;
  id: Id;
  pieceId: Id;
  /** Human-readable Korean description, e.g. "앞판 · 엉덩이 옆점 · 수식점". */
  description: string;
}

export interface LassoSelection {
  /** Elements inside the circle: the only ones a command may change. */
  targets: AssistElement[];
  /** Set when targets is empty: the nearest segment, offered as a suggestion. */
  nearestSuggestion?: AssistElement;
}

/** Commands the model may choose (PRD R13). Deltas are mm. */
export type AssistCommand =
  | { type: 'offset_point'; pointId: Id; axis: 'x' | 'y'; deltaMm: number }
  | { type: 'reset_offset'; pointId: Id; axis: 'x' | 'y' }
  | { type: 'move_free_point'; pointId: Id; dxMm: number; dyMm: number }
  | { type: 'set_dimension'; dimensionId: Id; valueMm: number }
  | { type: 'lock_axis'; pointId: Id; axis: 'x' | 'y'; locked: boolean }
  | { type: 'match_segment_length'; segmentId: Id; referenceSegmentId: Id; pointId: Id; axis: 'x' | 'y' };

export interface AssistRejection {
  code: 'not-a-target' | 'locked-axis' | 'referenced-point' | 'unknown-element' | 'invalid-value' | 'not-applicable';
  /** Korean, shown in the bubble. */
  message: string;
}

/** One value the user will see change in the preview. */
export interface AssistChange {
  elementId: Id;
  /** Korean label, e.g. "앞판 · 엉덩이 옆점 · X". */
  label: string;
  /** e.g. { base: 260, offset: 0, value: 260 } → { base: 260, offset: 5, value: 265 }. */
  before: { base: number; offset: number; value: number };
  after: { base: number; offset: number; value: number };
}

/** Model reply, already validated (PRD R13–R14). */
export type AssistReply =
  | { kind: 'commands'; commands: AssistCommand[]; summary: string }
  | { kind: 'question'; question: string; options: { label: string; elementId?: Id }[] }
  | { kind: 'cannot'; reason: string };

/** What the client sends to the model; also shown by "전송 내용 보기". Never holds dimension values. */
export interface AssistContext {
  request: string;
  targets: AssistElement[];
  references: AssistElement[];
  /** Prior clarification turns for this request (max 2, PRD R14). */
  clarifications: { question: string; answer: string }[];
}
