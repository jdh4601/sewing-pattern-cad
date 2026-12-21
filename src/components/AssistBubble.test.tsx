import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import type { AssistClient, AssistOutcome } from '../ai/assistClient';
import { evaluatePatternDocument, selectInLassoDoc } from '../ui/coreAdapter';
import { createSkirtPracticeDocument } from '../ui/fixtures/skirtFixture';
import { createInitialState, editorReducer } from '../ui/state/reducer';
import { AssistBubble } from './AssistBubble';

const HIP_LASSO = [
  { x: 240, y: 160 },
  { x: 280, y: 160 },
  { x: 280, y: 200 },
  { x: 240, y: 200 },
];

const TWO_POINT_LASSO = [
  { x: 240, y: -10 },
  { x: 280, y: -10 },
  { x: 280, y: 200 },
  { x: 240, y: 200 },
];

describe('Task 29: minimal AssistBubble (chip, overflow menu, IME, Esc/outside close, preview/undo)', () => {
  it('renders_minimalPromptWithoutHeadingOrExpandedList_andTogglesCandidateChipAndNumbers', () => {
    const doc = createSkirtPracticeDocument();
    const evaluated = evaluatePatternDocument(doc);
    const selection = selectInLassoDoc(doc, evaluated, TWO_POINT_LASSO);
    const onShowNumbersChange = vi.fn();

    render(
      <AssistBubble
        document={doc}
        evaluated={evaluated}
        path={TWO_POINT_LASSO}
        selection={selection}
        assistEnabled={true}
        client={{ ask: vi.fn() }}
        onShowNumbersChange={onShowNumbersChange}
        onPreviewChange={vi.fn()}
        onApply={vi.fn()}
        onSaveNote={vi.fn()}
        onOpenSettings={vi.fn()}
        onClose={vi.fn()}
      />,
    );

    expect(screen.queryByText('영역 지정 수정')).toBeNull();
    expect(screen.queryByRole('list', { name: '선택된 후보 목록' })).toBeNull();

    const chip = screen.getByRole('button', { name: new RegExp(`${selection.targets.length}개 선택`) });
    fireEvent.click(chip);

    expect(screen.getByRole('list', { name: '선택된 후보 목록' })).toBeTruthy();
    expect(onShowNumbersChange).toHaveBeenLastCalledWith(true);
  });

  it('guards_koreanImeOnEnter_andClosesOnEscOrOutsideClickWithoutChanges', () => {
    const doc = createSkirtPracticeDocument();
    const evaluated = evaluatePatternDocument(doc);
    const selection = selectInLassoDoc(doc, evaluated, HIP_LASSO);
    const ask = vi.fn();
    const onApply = vi.fn();
    const onClose = vi.fn();

    render(
      <div>
        <div data-testid="outside-area">외부</div>
        <AssistBubble
          document={doc}
          evaluated={evaluated}
          path={HIP_LASSO}
          selection={selection}
          assistEnabled={true}
          client={{ ask }}
          onPreviewChange={vi.fn()}
          onApply={onApply}
          onSaveNote={vi.fn()}
          onOpenSettings={vi.fn()}
          onClose={onClose}
        />
      </div>,
    );

    const input = screen.getByLabelText('자연어 수정 요청');
    fireEvent.compositionStart(input);
    fireEvent.change(input, { target: { value: '여기 5 mm 바깥으로' } });
    fireEvent.keyDown(input, { key: 'Enter', isComposing: true });
    expect(ask).not.toHaveBeenCalled();

    fireEvent.keyDown(input, { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(1);

    fireEvent.pointerDown(screen.getByTestId('outside-area'));
    expect(onClose).toHaveBeenCalledTimes(2);
    expect(onApply).not.toHaveBeenCalled();
  });

  it('shows_minimalClarificationAndShortPreview_thenAppliesAsSingleUndoStep', async () => {
    const doc = createSkirtPracticeDocument();
    const evaluated = evaluatePatternDocument(doc);
    const selection = selectInLassoDoc(doc, evaluated, TWO_POINT_LASSO);

    let callCount = 0;
    const client: AssistClient = {
      ask: vi.fn(async (): Promise<AssistOutcome> => {
        callCount += 1;
        if (callCount === 1) {
          return {
            ok: true,
            reply: {
              kind: 'question',
              question: '어느 점을 옮길까요?',
              options: [
                { label: '앞판 허리 옆점', elementId: 'f-waist-side' },
                { label: '앞판 엉덩이 옆점', elementId: 'f-hip-side' },
              ],
            },
          };
        }
        return {
          ok: true,
          reply: {
            kind: 'commands',
            summary: '앞판 엉덩이 옆점 X +5 mm',
            commands: [{ type: 'offset_point', pointId: 'f-hip-side', axis: 'x', deltaMm: 5 }],
          },
        };
      }),
    };

    const onPreviewChange = vi.fn();
    const onApply = vi.fn();

    render(
      <AssistBubble
        document={doc}
        evaluated={evaluated}
        path={TWO_POINT_LASSO}
        selection={selection}
        assistEnabled={true}
        client={client}
        onPreviewChange={onPreviewChange}
        onApply={onApply}
        onSaveNote={vi.fn()}
        onOpenSettings={vi.fn()}
        onClose={vi.fn()}
      />,
    );

    const input = screen.getByLabelText('자연어 수정 요청');
    fireEvent.change(input, { target: { value: '여기 5 mm 바깥으로' } });
    fireEvent.click(screen.getByRole('button', { name: '요청 보내기' }));

    expect(await screen.findByText('어느 점을 옮길까요?')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /앞판 엉덩이 옆점/ }));

    expect(await screen.findByText(/앞판.*엉덩이 옆점.*X.*\+5 mm/)).toBeTruthy();
    expect(onPreviewChange).toHaveBeenLastCalledWith(
      expect.objectContaining({
        changes: expect.arrayContaining([
          expect.objectContaining({ elementId: 'f-hip-side' }),
        ]),
      }),
    );

    fireEvent.click(screen.getByRole('button', { name: '적용' }));
    expect(onApply).toHaveBeenCalledTimes(1);

    const appliedDoc = onApply.mock.calls[0]![0];
    let state = createInitialState(doc);
    state = editorReducer(state, { type: 'APPLY_ASSIST_DOCUMENT', document: appliedDoc });
    expect(state.evaluated.points.get('f-hip-side')?.x.value).toBe(265);
    expect(state.history.past).toHaveLength(1);

    state = editorReducer(state, { type: 'UNDO' });
    expect(state.evaluated.points.get('f-hip-side')?.x.value).toBe(260);
  });

  it('exposes_payloadInspectAndSaveNoteInOverflowMenu_andShortOffNoticeWithSettingsLink', async () => {
    const doc = createSkirtPracticeDocument();
    const evaluated = evaluatePatternDocument(doc);
    const selection = selectInLassoDoc(doc, evaluated, HIP_LASSO);
    const onSaveNote = vi.fn();
    const onOpenSettings = vi.fn();

    render(
      <AssistBubble
        document={doc}
        evaluated={evaluated}
        path={HIP_LASSO}
        selection={selection}
        assistEnabled={false}
        client={null}
        onPreviewChange={vi.fn()}
        onApply={vi.fn()}
        onSaveNote={onSaveNote}
        onOpenSettings={onOpenSettings}
        onClose={vi.fn()}
      />,
    );

    // Short muted notice: 브리지 꺼짐 · 설정
    expect(screen.getByText('브리지 꺼짐')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: '설정' }));
    expect(onOpenSettings).toHaveBeenCalledTimes(1);

    const input = screen.getByLabelText('자연어 수정 요청');
    fireEvent.change(input, { target: { value: '옆선 5 mm 여유 추가' } });

    // Open overflow menu '⋯' -> 전송 내용 보기
    fireEvent.click(screen.getByRole('button', { name: '더 보기' }));
    fireEvent.click(screen.getByRole('menuitem', { name: '전송 내용 보기' }));
    const payload = await screen.findByLabelText('전송 내용 미리보기');
    expect(payload.textContent).toContain('옆선 5 mm 여유 추가');
    expect(payload.textContent).not.toContain('960');
    expect(payload.textContent).not.toContain('600');

    // Open overflow menu '⋯' -> 메모로 남기기
    fireEvent.click(screen.getByRole('button', { name: '더 보기' }));
    fireEvent.click(screen.getByRole('menuitem', { name: '메모로 남기기' }));
    expect(onSaveNote).toHaveBeenCalledWith(
      expect.objectContaining({
        text: '옆선 5 mm 여유 추가',
        status: 'open',
        path: HIP_LASSO,
      }),
    );
  });

  it('blocks_lockedAxisCommand_andShowsRejectionReasonInBubble', async () => {
    const base = createSkirtPracticeDocument();
    const lockedDoc = {
      ...base,
      points: base.points.map((p) =>
        p.id === 'f-hip-side' && p.x.kind === 'formula'
          ? { ...p, x: { ...p.x, locked: true } }
          : p,
      ),
    };
    const evaluated = evaluatePatternDocument(lockedDoc);
    const selection = selectInLassoDoc(lockedDoc, evaluated, HIP_LASSO);
    const onApply = vi.fn();
    const client: AssistClient = {
      ask: vi.fn(async (): Promise<AssistOutcome> => ({
        ok: true,
        reply: {
          kind: 'commands',
          summary: '잠긴 축 이동 시도',
          commands: [{ type: 'offset_point', pointId: 'f-hip-side', axis: 'x', deltaMm: 5 }],
        },
      })),
    };

    render(
      <AssistBubble
        document={lockedDoc}
        evaluated={evaluated}
        path={HIP_LASSO}
        selection={selection}
        assistEnabled={true}
        client={client}
        onPreviewChange={vi.fn()}
        onApply={onApply}
        onSaveNote={vi.fn()}
        onOpenSettings={vi.fn()}
        onClose={vi.fn()}
      />,
    );

    fireEvent.change(screen.getByLabelText('자연어 수정 요청'), { target: { value: '5 mm 이동' } });
    fireEvent.click(screen.getByRole('button', { name: '요청 보내기' }));

    await waitFor(() => {
      const alertText = screen.getByRole('alert').textContent ?? '';
      expect(alertText.length).toBeGreaterThan(0);
      expect(alertText).toMatch(/잠긴 축|이동할 수 없습니다/);
    });
    expect(onApply).not.toHaveBeenCalled();
  });

  it('fills_inputWhenClickableExampleChipIsClicked', () => {
    const doc = createSkirtPracticeDocument();
    const evaluated = evaluatePatternDocument(doc);
    const selection = selectInLassoDoc(doc, evaluated, HIP_LASSO);

    render(
      <AssistBubble
        document={doc}
        evaluated={evaluated}
        path={HIP_LASSO}
        selection={selection}
        assistEnabled={true}
        client={{ ask: vi.fn() }}
        onPreviewChange={vi.fn()}
        onApply={vi.fn()}
        onSaveNote={vi.fn()}
        onOpenSettings={vi.fn()}
        onClose={vi.fn()}
      />,
    );

    const exampleChip = screen.getByRole('button', { name: /^예:/ });
    expect(exampleChip.textContent).toContain('예:');
    fireEvent.click(exampleChip);

    const input = screen.getByLabelText('자연어 수정 요청') as HTMLInputElement;
    expect(input.value).toContain('5 mm 바깥으로');
  });

  it('shows_spinnerAndCancelButton_whileWaitingForCli_andAbortsOnCancel', async () => {
    const doc = createSkirtPracticeDocument();
    const evaluated = evaluatePatternDocument(doc);
    const selection = selectInLassoDoc(doc, evaluated, HIP_LASSO);

    let capturedSignal: AbortSignal | undefined;
    const pendingClient: AssistClient = {
      ask: vi.fn((_ctx, signal) => {
        capturedSignal = signal;
        return new Promise<AssistOutcome>(() => {
          // Intentionally unresolved to simulate ~10 s CLI run
        });
      }),
    };

    render(
      <AssistBubble
        document={doc}
        evaluated={evaluated}
        path={HIP_LASSO}
        selection={selection}
        assistEnabled={true}
        client={pendingClient}
        onPreviewChange={vi.fn()}
        onApply={vi.fn()}
        onSaveNote={vi.fn()}
        onOpenSettings={vi.fn()}
        onClose={vi.fn()}
      />,
    );

    fireEvent.change(screen.getByLabelText('자연어 수정 요청'), { target: { value: '5 mm 바깥으로' } });
    fireEvent.click(screen.getByRole('button', { name: '요청 보내기' }));

    expect(screen.getByRole('status').textContent).toContain('생각 중…');
    expect(capturedSignal?.aborted).toBe(false);

    fireEvent.click(screen.getByRole('button', { name: '요청 취소' }));
    expect(capturedSignal?.aborted).toBe(true);
    expect(screen.queryByText('생각 중…')).toBeNull();
    expect((screen.getByLabelText('자연어 수정 요청') as HTMLInputElement).value).toBe('5 mm 바깥으로');
  });
});
