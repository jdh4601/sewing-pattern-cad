import { useCallback, useEffect, useRef, useState } from 'react';

import type { AssistClient } from '../ai/assistClient';
import type { Annotation, DisplayUnit, EvaluatedDocument, PatternDocument } from '../model/document';
import { AnnotationStatus } from '../model/document';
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
  exampleRequestForSelection,
  validateAssistCommandDoc,
} from '../ui/coreAdapter';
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
  onShowNumbersChange?: (show: boolean) => void;
  onPreviewChange: (preview: AssistPreview | null) => void;
  onApply: (nextDocument: PatternDocument) => void;
  onSaveNote: (annotation: Annotation) => void;
  onOpenSettings: () => void;
  onClose: () => void;
}

function formatNum(mm: number, unit: DisplayUnit): string {
  const value = unit === 'cm' ? mm / 10 : mm;
  return String(Math.round(value * 100) / 100);
}

function formatCompactChange(change: AssistChange, unit: DisplayUnit): string {
  const label = change.label.replace(/\s*·\s*/g, ' ');
  const delta = change.after.value - change.before.value;
  if (Math.abs(delta) < 1e-6) {
    return `${label} ${formatNum(change.after.value, unit)} ${unit}`;
  }
  const sign = delta > 0 ? '+' : '-';
  return `${label} ${sign}${formatNum(Math.abs(delta), unit)} ${unit}`;
}

export function AssistBubble({
  document: patternDoc,
  evaluated,
  path,
  selection,
  initialText = '',
  assistEnabled,
  client,
  positionStyle,
  pickedCandidate = null,
  onShowNumbersChange,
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
  const [chipPinned, setChipPinned] = useState(false);
  const [chipHovered, setChipHovered] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);

  const bubbleRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const composingRef = useRef(false);
  const abortRef = useRef<AbortController | null>(null);
  const handledPickRef = useRef<number>(0);

  const listExpanded = chipPinned || chipHovered;
  const shouldShowNumbers = listExpanded || phase.kind === 'question';

  useEffect(() => {
    onShowNumbersChange?.(shouldShowNumbers);
  }, [onShowNumbersChange, shouldShowNumbers]);

  useEffect(() => {
    return () => {
      onShowNumbersChange?.(false);
      abortRef.current?.abort();
    };
  }, [onShowNumbersChange]);

  const handleClose = useCallback(() => {
    abortRef.current?.abort();
    onPreviewChange(null);
    onShowNumbersChange?.(false);
    onClose();
  }, [onClose, onPreviewChange, onShowNumbersChange]);

  useEffect(() => {
    const handleOutsidePointerDown = (event: PointerEvent) => {
      const target = event.target as HTMLElement | null;
      if (!target) return;
      if (bubbleRef.current?.contains(target)) return;
      if (target.closest('.cad-lasso-badge')) return;
      handleClose();
    };
    window.document.addEventListener('pointerdown', handleOutsidePointerDown);
    return () => window.document.removeEventListener('pointerdown', handleOutsidePointerDown);
  }, [handleClose]);

  const submitRequest = useCallback(
    async (
      text: string,
      nextClarifications: AssistContext['clarifications'],
      sel: LassoSelection,
    ) => {
      const trimmed = text.trim();
      if (!trimmed) return;
      if (!assistEnabled || !client) {
        setErrorMsg('브리지 꺼짐');
        return;
      }

      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;
      setErrorMsg(null);
      setMenuOpen(false);
      setPhase({ kind: 'loading' });
      onPreviewChange(null);

      const context = buildAssistContextDoc(patternDoc, evaluated, sel, trimmed, nextClarifications);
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
          setErrorMsg('대상을 직접 선택해 주세요.');
          return;
        }
        setPhase({ kind: 'question', question: reply.question, options: reply.options });
        return;
      }

      const targetIds = sel.targets.map((t) => t.id);
      for (const cmd of reply.commands) {
        const check = validateAssistCommandDoc(patternDoc, evaluated, cmd, targetIds);
        if (!check.ok) {
          setPhase({ kind: 'input' });
          setErrorMsg(check.error.message);
          return;
        }
      }

      const previewRes = buildAssistPreviewDoc(patternDoc, evaluated, reply.commands);
      if (!previewRes.ok) {
        setPhase({ kind: 'input' });
        setErrorMsg(previewRes.error.message);
        return;
      }

      onPreviewChange(previewRes.value);
      setPhase({ kind: 'preview', summary: reply.summary, preview: previewRes.value });
    },
    [assistEnabled, client, evaluated, onPreviewChange, patternDoc],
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
    setMenuOpen(false);
    if (payloadPreview !== null) {
      setPayloadPreview(null);
      return;
    }
    const ctx = buildAssistContextDoc(
      patternDoc,
      evaluated,
      activeSelection,
      requestText.trim() || '(입력 대기)',
      clarifications,
    );
    const described = await describeAssistRequestDoc(ctx);
    setPayloadPreview(described);
  };

  const handleSaveNote = () => {
    setMenuOpen(false);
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
    onShowNumbersChange?.(false);
    onSaveNote(note);
  };

  const candidatePrefix = (elementId?: string): string => {
    if (!elementId) return '';
    const idx = activeSelection.targets.findIndex((t) => t.id === elementId);
    return idx >= 0 ? `${circledNumber(idx)} ` : '';
  };

  const canSend = assistEnabled && client !== null && requestText.trim().length > 0;
  const targetCount = activeSelection.targets.length;
  const exampleRequest = exampleRequestForSelection(activeSelection, patternDoc);

  const handleCancelPending = () => {
    abortRef.current?.abort();
    abortRef.current = null;
    setPhase({ kind: 'input' });
  };

  return (
    <div
      ref={bubbleRef}
      className="assist-bubble"
      style={positionStyle}
      role="dialog"
      aria-label="영역 지정 자연어 수정 말풍선"
      onPointerDown={(event) => event.stopPropagation()}
      onKeyDown={(event) => {
        if (event.key === 'Escape') {
          event.stopPropagation();
          handleClose();
        }
      }}
    >
      <div className="assist-micro-row">
        {targetCount > 0 ? (
          <div
            className="assist-chip-wrap"
            onMouseEnter={() => setChipHovered(true)}
            onMouseLeave={() => setChipHovered(false)}
          >
            <button
              type="button"
              className={`assist-chip${listExpanded ? ' is-open' : ''}`}
              aria-expanded={listExpanded}
              onClick={() => setChipPinned((prev) => !prev)}
            >
              {targetCount}개 선택
            </button>
          </div>
        ) : activeSelection.nearestSuggestion ? (
          <button
            type="button"
            className="assist-chip"
            onClick={() =>
              setActiveSelection({ targets: [activeSelection.nearestSuggestion!] })
            }
          >
            가까운 선 선택
          </button>
        ) : (
          <span className="assist-chip-muted">선택 없음</span>
        )}

        <div className="assist-menu-wrap">
          <button
            type="button"
            className="assist-overflow-btn"
            aria-label="더 보기"
            aria-haspopup="menu"
            aria-expanded={menuOpen}
            onClick={() => setMenuOpen((prev) => !prev)}
          >
            ⋯
          </button>
          {menuOpen && (
            <div className="assist-overflow-menu" role="menu">
              <button
                type="button"
                className="assist-menu-item"
                role="menuitem"
                onClick={() => void handleTogglePayload()}
              >
                전송 내용 보기
              </button>
              <button
                type="button"
                className="assist-menu-item"
                role="menuitem"
                onClick={handleSaveNote}
              >
                메모로 남기기
              </button>
            </div>
          )}
        </div>
      </div>

      {listExpanded && targetCount > 0 && (
        <ul className="assist-candidate-list" aria-label="선택된 후보 목록">
          {activeSelection.targets.map((target, idx) => (
            <li key={`${target.kind}-${target.id}`}>
              <span className="assist-cand-num">{circledNumber(idx)}</span> {target.description}
            </li>
          ))}
        </ul>
      )}

      {phase.kind === 'input' || phase.kind === 'loading' ? (
        <div className="assist-input-bar">
          <input
            ref={inputRef}
            type="text"
            className="assist-input"
            aria-label="자연어 수정 요청"
            placeholder="무엇을 바꿀까요?"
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
                setClarifications([]);
                void submitRequest(requestText, [], activeSelection);
              }
            }}
          />
          <button
            type="button"
            className="assist-send-btn"
            aria-label="요청 보내기"
            disabled={!canSend || phase.kind === 'loading'}
            onClick={() => {
              setClarifications([]);
              void submitRequest(requestText, [], activeSelection);
            }}
          >
            <svg width="14" height="14" viewBox="0 0 16 16" aria-hidden="true">
              <path
                d="M8 13V3M3.5 7.5L8 3l4.5 4.5"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </button>
        </div>
      ) : null}

      {phase.kind === 'input' && requestText.trim().length === 0 && (
        <button
          type="button"
          className="assist-example-chip"
          onClick={() => {
            setRequestText(exampleRequest);
            inputRef.current?.focus();
          }}
        >
          예: {exampleRequest}
        </button>
      )}

      {phase.kind === 'loading' && (
        <div className="assist-loading-row">
          <span className="assist-spinner" aria-hidden="true" />
          <span className="assist-muted-line" role="status">
            생각 중…
          </span>
          <button
            type="button"
            className="assist-link-btn assist-cancel-btn"
            aria-label="요청 취소"
            onClick={handleCancelPending}
          >
            취소
          </button>
        </div>
      )}

      {phase.kind === 'input' && (!assistEnabled || !client) && (
        <p className="assist-muted-line">
          <span>브리지 꺼짐</span>
          <span aria-hidden="true"> · </span>
          <button
            type="button"
            className="assist-link-btn"
            onClick={onOpenSettings}
          >
            설정
          </button>
        </p>
      )}

      {phase.kind === 'question' && (
        <div className="assist-question">
          <p className="assist-question-text">{phase.question}</p>
          <div className="assist-options">
            {phase.options.map((opt, idx) => (
              <button
                key={`${opt.label}-${idx}`}
                type="button"
                className="assist-option-btn"
                onClick={() => answerClarification(opt.label)}
              >
                {candidatePrefix(opt.elementId)}
                {opt.label}
              </button>
            ))}
          </div>
        </div>
      )}

      {phase.kind === 'preview' && (
        <div className="assist-preview" aria-label="변경 미리보기">
          <p className="assist-preview-line">
            {phase.preview.changes.length > 0
              ? phase.preview.changes
                  .map((c) => formatCompactChange(c, patternDoc.displayUnit))
                  .join(' · ')
              : phase.summary}
          </p>
          <div className="assist-preview-actions">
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
            <button
              type="button"
              className="btn btn-sm btn-primary"
              aria-label="적용"
              onClick={() => {
                onPreviewChange(null);
                onShowNumbersChange?.(false);
                onApply(phase.preview.next);
              }}
            >
              적용
            </button>
          </div>
        </div>
      )}

      {errorMsg && (
        <p className="assist-error-line" role="alert">
          {errorMsg}
        </p>
      )}

      {payloadPreview !== null && (
        <pre className="assist-payload-pre" aria-label="전송 내용 미리보기">
          {payloadPreview}
        </pre>
      )}
    </div>
  );
}
