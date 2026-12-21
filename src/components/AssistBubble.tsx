import { useCallback, useEffect, useRef, useState } from 'react';

import type { AssistClient } from '../ai/assistClient';
import type {
  AssistChange,
  AssistContext,
  AssistElement,
  AssistPreview,
  LassoPath,
  LassoSelection,
} from '../ui/coreAdapter';
import {
  buildAssistContextDoc,
  buildAssistPreviewDoc,
  describeAssistRequestDoc,
  validateAssistCommandDoc,
} from '../ui/coreAdapter';
import type { Annotation, DisplayUnit, EvaluatedDocument, PatternDocument } from '../model/document';
import { AnnotationStatus } from '../model/document';
import { isImeComposing } from '../ui/formulaErrors';
import { circledNumber } from '../ui/lasso';

const MAX_CLARIFICATIONS = 2;

type BubblePhase =
  | { kind: 'input' }
  | { kind: 'loading' }
  | { kind: 'question'; question: string; options: { label: string; elementId?: string }[] }
  | { kind: 'preview'; summary: string; preview: AssistPreview };

interface AssistBubbleProps {
  document: PatternDocument;
  evaluated: EvaluatedDocument;
  path: LassoPath;
  selection: LassoSelection;
  initialText?: string;
  assistEnabled: boolean;
  client: AssistClient | null;
  positionStyle?: React.CSSProperties;
  pickedCandidate?: { element: AssistElement; nonce: number } | null;
  onPreviewChange: (preview: AssistPreview | null) => void;
  onApply: (nextDocument: PatternDocument) => void;
  onSaveNote: (annotation: Annotation) => void;
  onOpenSettings: () => void;
  onClose: () => void;
}

function formatAxisVal(mm: number, unit: DisplayUnit): string {
  const value = unit === 'cm' ? mm / 10 : mm;
  const rounded = Math.round(value * 100) / 100;
  return String(rounded);
}

function formatSignedVal(mm: number, unit: DisplayUnit): string {
  if (Math.abs(mm) < 1e-9) return '0';
  const sign = mm > 0 ? '+' : '-';
  return `${sign}${formatAxisVal(Math.abs(mm), unit)}`;
}

function formatChangeLine(change: AssistChange, unit: DisplayUnit): string {
  const b = change.before;
  const a = change.after;
  const offsetText =
    b.offset !== a.offset
      ? `보정 ${formatSignedVal(b.offset, unit)} → ${formatSignedVal(a.offset, unit)} · `
      : '';
  return `${change.label} · 수식값 ${formatAxisVal(a.base, unit)} · ${offsetText}결과 ${formatAxisVal(b.value, unit)} → ${formatAxisVal(a.value, unit)} ${unit}`;
}

export function AssistBubble({
  document,
  evaluated,
  path,
  selection,
  initialText = '',
  assistEnabled,
  client,
  positionStyle,
  pickedCandidate = null,
  onPreviewChange,
  onApply,
  onSaveNote,
  onOpenSettings,
  onClose,
}: AssistBubbleProps) {
  const [requestText, setRequestText] = useState(initialText);
  const [activeSelection, setActiveSelection] = useState<LassoSelection>(selection);
  const [clarifications, setClarifications] = useState<AssistContext['clarifications']>([]);
  const [phase, setPhase] = useState<BubblePhase>({ kind: 'input' });
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [payloadPreview, setPayloadPreview] = useState<string | null>(null);

  const composingRef = useRef(false);
  const abortRef = useRef<AbortController | null>(null);
  const handledPickRef = useRef<number>(0);

  const handleClose = useCallback(() => {
    abortRef.current?.abort();
    onPreviewChange(null);
    onClose();
  }, [onClose, onPreviewChange]);

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
    };
  }, []);

  const submitRequest = useCallback(
    async (
      text: string,
      nextClarifications: AssistContext['clarifications'],
      sel: LassoSelection,
    ) => {
      const trimmed = text.trim();
      if (!trimmed) {
        setErrorMsg('수정 요청을 입력해 주세요.');
        return;
      }
      if (!assistEnabled || !client) {
        setErrorMsg(
          !assistEnabled
            ? '자연어 수정 기능이 꺼져 있습니다. 설정에서 API 키를 입력해 켤 수 있습니다.'
            : 'Claude API 키가 설정되지 않았습니다. 설정에서 키를 입력해 주세요.',
        );
        return;
      }

      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;
      setErrorMsg(null);
      setPhase({ kind: 'loading' });
      onPreviewChange(null);

      const context = buildAssistContextDoc(document, evaluated, sel, trimmed, nextClarifications);
      const outcome = await client.ask(context, controller.signal);
      if (controller.signal.aborted) return;

      if (!outcome.ok) {
        setPhase({ kind: 'input' });
        setErrorMsg(outcome.error.message);
        return;
      }

      const { reply } = outcome;
      if (reply.kind === 'cannot') {
        setPhase({ kind: 'input' });
        setErrorMsg(reply.reason);
        return;
      }

      if (reply.kind === 'question') {
        if (nextClarifications.length >= MAX_CLARIFICATIONS) {
          setPhase({ kind: 'input' });
          setErrorMsg(
            '되묻기 최대 횟수(2회)에 도달했습니다. 도면에서 대상을 직접 선택하거나 더 구체적으로 입력해 주세요.',
          );
          return;
        }
        setPhase({ kind: 'question', question: reply.question, options: reply.options });
        return;
      }

      const targetIds = sel.targets.map((t) => t.id);
      for (const cmd of reply.commands) {
        const check = validateAssistCommandDoc(document, evaluated, cmd, targetIds);
        if (!check.ok) {
          setPhase({ kind: 'input' });
          setErrorMsg(check.error.message);
          return;
        }
      }

      const previewRes = buildAssistPreviewDoc(document, evaluated, reply.commands);
      if (!previewRes.ok) {
        setPhase({ kind: 'input' });
        setErrorMsg(previewRes.error.message);
        return;
      }

      onPreviewChange(previewRes.value);
      setPhase({ kind: 'preview', summary: reply.summary, preview: previewRes.value });
    },
    [assistEnabled, client, document, evaluated, onPreviewChange],
  );

  const answerClarification = useCallback(
    (answerLabel: string) => {
      if (phase.kind !== 'question') return;
      const nextClarifications = [
        ...clarifications,
        { question: phase.question, answer: answerLabel },
      ];
      setClarifications(nextClarifications);
      void submitRequest(requestText, nextClarifications, activeSelection);
    },
    [activeSelection, clarifications, phase, requestText, submitRequest],
  );

  useEffect(() => {
    if (!pickedCandidate || pickedCandidate.nonce === handledPickRef.current) return;
    handledPickRef.current = pickedCandidate.nonce;
    if (phase.kind === 'question') {
      const idx = activeSelection.targets.findIndex((t) => t.id === pickedCandidate.element.id);
      const prefix = idx >= 0 ? `${circledNumber(idx)} ` : '';
      queueMicrotask(() => {
        answerClarification(`${prefix}${pickedCandidate.element.description}`);
      });
    }
  }, [activeSelection.targets, answerClarification, phase.kind, pickedCandidate]);

  const handleTogglePayload = async () => {
    if (payloadPreview !== null) {
      setPayloadPreview(null);
      return;
    }
    const ctx = buildAssistContextDoc(
      document,
      evaluated,
      activeSelection,
      requestText.trim() || '(입력 대기 중)',
      clarifications,
    );
    const described = await describeAssistRequestDoc(ctx);
    setPayloadPreview(described);
  };

  const handleSaveNote = () => {
    const trimmed = requestText.trim() || '영역 메모';
    const note: Annotation = {
      id: `note-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
      path: [...path],
      text: trimmed,
      createdAt: new Date().toISOString(),
      status: AnnotationStatus.Open,
      targetIds: activeSelection.targets.map((t) => t.id),
    };
    onPreviewChange(null);
    onSaveNote(note);
  };

  const handleAcceptSuggestion = () => {
    if (!activeSelection.nearestSuggestion) return;
    setActiveSelection({ targets: [activeSelection.nearestSuggestion] });
  };

  const candidateIndexOf = (elementId?: string): string => {
    if (!elementId) return '';
    const idx = activeSelection.targets.findIndex((t) => t.id === elementId);
    return idx >= 0 ? `${circledNumber(idx)} ` : '';
  };

  const canSend = assistEnabled && client !== null && requestText.trim().length > 0;

  return (
    <div
      className="assist-bubble"
      style={positionStyle}
      role="dialog"
      aria-label="영역 지정 자연어 수정 말풍선"
      onKeyDown={(event) => {
        if (event.key === 'Escape') {
          event.stopPropagation();
          handleClose();
        }
      }}
    >
      <div className="assist-bubble-header">
        <strong>영역 지정 수정</strong>
        <span className="badge">후보 {activeSelection.targets.length}개</span>
        <button
          type="button"
          className="btn-icon"
          aria-label="말풍선 닫기"
          onClick={handleClose}
        >
          ×
        </button>
      </div>

      {activeSelection.targets.length === 0 && activeSelection.nearestSuggestion && (
        <div className="assist-suggestion">
          <span>
            동그라미 안에 요소가 없습니다. 가장 가까운 선:{' '}
            <strong>{activeSelection.nearestSuggestion.description}</strong>
          </span>
          <button type="button" className="btn btn-sm" onClick={handleAcceptSuggestion}>
            이 선 선택
          </button>
        </div>
      )}

      {activeSelection.targets.length > 0 && (
        <ul className="assist-candidate-list" aria-label="선택된 후보 목록">
          {activeSelection.targets.map((target, idx) => (
            <li key={`${target.kind}-${target.id}`}>
              <span className="assist-cand-num">{circledNumber(idx)}</span> {target.description}
            </li>
          ))}
        </ul>
      )}

      <div className="assist-input-row">
        <input
          type="text"
          className="field-input assist-text-input"
          aria-label="자연어 수정 요청"
          placeholder="예: 여기 5 mm 바깥으로"
          value={requestText}
          disabled={phase.kind === 'loading'}
          onCompositionStart={() => {
            composingRef.current = true;
          }}
          onCompositionEnd={() => {
            composingRef.current = false;
          }}
          onChange={(e) => setRequestText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !isImeComposing(e, composingRef.current)) {
              e.preventDefault();
              void submitRequest(requestText, [], activeSelection);
            }
          }}
        />
      </div>

      {(!assistEnabled || !client) && (
        <div className="assist-off-notice">
          <span>
            {!assistEnabled
              ? '자연어 수정 기능이 꺼져 있습니다.'
              : 'API 키가 설정되지 않았습니다.'}
          </span>
          <button type="button" className="btn btn-sm" onClick={onOpenSettings}>
            설정 열기
          </button>
        </div>
      )}

      {phase.kind === 'loading' && (
        <p className="muted" role="status">
          요청을 해석하는 중입니다...
        </p>
      )}

      {phase.kind === 'question' && (
        <div className="assist-question-box">
          <div className="assist-question-head">
            <strong>{phase.question}</strong>
            <span className="badge">
              되묻기 {clarifications.length + 1}/{MAX_CLARIFICATIONS}
            </span>
          </div>
          <div className="assist-options">
            {phase.options.map((opt, idx) => (
              <button
                key={`${opt.label}-${idx}`}
                type="button"
                className="btn btn-sm"
                onClick={() => answerClarification(opt.label)}
              >
                {candidateIndexOf(opt.elementId)}
                {opt.label}
              </button>
            ))}
          </div>
          <p className="muted">버튼을 누르거나 도면의 ①·② 번호를 클릭해 답할 수 있습니다.</p>
        </div>
      )}

      {phase.kind === 'preview' && (
        <div className="assist-preview-box" aria-label="변경 미리보기">
          <strong>미리보기: {phase.summary}</strong>
          <ul className="assist-change-list">
            {phase.preview.changes.map((change, idx) => (
              <li key={`${change.elementId}-${idx}`}>
                {formatChangeLine(change, document.displayUnit)}
              </li>
            ))}
          </ul>
          <p className="muted">도면에 바뀐 윤곽이 점선으로 표시됩니다. 적용은 실행 취소 한 단계입니다.</p>
          <div className="assist-actions">
            <button
              type="button"
              className="btn btn-sm btn-primary"
              aria-label="적용"
              onClick={() => {
                onPreviewChange(null);
                onApply(phase.preview.next);
              }}
            >
              적용
            </button>
            <button
              type="button"
              className="btn btn-sm"
              aria-label="취소"
              onClick={() => {
                onPreviewChange(null);
                setPhase({ kind: 'input' });
              }}
            >
              취소
            </button>
          </div>
        </div>
      )}

      {errorMsg && (
        <p className="field-error" role="alert">
          {errorMsg}
        </p>
      )}

      {payloadPreview !== null && (
        <pre className="assist-payload-pre" aria-label="전송 내용 미리보기">
          {payloadPreview}
        </pre>
      )}

      <div className="assist-footer-actions">
        <button
          type="button"
          className="btn btn-sm"
          aria-label="전송 내용 보기"
          onClick={() => void handleTogglePayload()}
        >
          전송 내용 보기
        </button>
        <button
          type="button"
          className="btn btn-sm"
          aria-label="메모로 남기기"
          onClick={handleSaveNote}
        >
          메모로 남기기
        </button>
        {phase.kind !== 'preview' && (
          <button
            type="button"
            className="btn btn-sm btn-primary"
            aria-label="요청 보내기"
            disabled={!canSend || phase.kind === 'loading'}
            onClick={() => {
              setClarifications([]);
              void submitRequest(requestText, [], activeSelection);
            }}
          >
            요청 보내기
          </button>
        )}
      </div>
    </div>
  );
}
