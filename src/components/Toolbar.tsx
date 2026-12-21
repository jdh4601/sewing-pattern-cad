import { useRef, useState } from 'react';

import type { DisplayUnit } from '../model/document';
import { isImeComposing } from '../ui/formulaErrors';
import type { ConnectMode, SnapSettings } from '../ui/state/types';
import { ToolKind } from '../ui/state/types';

interface ToolbarProps {
  tool: ToolKind;
  unit: DisplayUnit;
  snapSettings: SnapSettings;
  connectMode: ConnectMode;
  draftPointCount: number;
  onSelectTool: (tool: ToolKind) => void;
  onUpdateSnap: (patch: Partial<SnapSettings>) => void;
  onChangeConnectMode: (mode: ConnectMode) => void;
  onPlaceNumericPoint: (xMm: number, yMm: number) => void;
  onFinishDraft: () => void;
  onCancelDraft: () => void;
}

const TOOL_ITEMS: ReadonlyArray<{ kind: ToolKind; label: string; hint: string }> = [
  { kind: ToolKind.Select, label: '선택', hint: '점·선 선택 및 드래그' },
  { kind: ToolKind.Point, label: '점', hint: '클릭 또는 숫자로 점 배치' },
  { kind: ToolKind.Line, label: '직선', hint: '두 점을 지정해 직선 생성' },
  { kind: ToolKind.Spline, label: '곡선', hint: '2개 이상 점을 지정해 보간 곡선 생성' },
  { kind: ToolKind.MovePiece, label: '조각 이동', hint: '조각 위치만 이동 (치수 불변)' },
  { kind: ToolKind.Measure, label: '비교 측정', hint: '두 선을 선택해 길이 차이 비교' },
  { kind: ToolKind.Lasso, label: '영역 지정', hint: '노란 동그라미를 그려 자연어 수정 또는 메모 남기기' },
];

export function Toolbar({
  tool,
  unit,
  snapSettings,
  connectMode,
  draftPointCount,
  onSelectTool,
  onUpdateSnap,
  onChangeConnectMode,
  onPlaceNumericPoint,
  onFinishDraft,
  onCancelDraft,
}: ToolbarProps) {
  const [xInput, setXInput] = useState('0');
  const [yInput, setYInput] = useState('0');
  const composingRef = useRef(false);

  const handlePlace = () => {
    const xRaw = Number(xInput.trim());
    const yRaw = Number(yInput.trim());
    if (!Number.isFinite(xRaw) || !Number.isFinite(yRaw)) return;
    const factor = unit === 'cm' ? 10 : 1;
    onPlaceNumericPoint(xRaw * factor, yRaw * factor);
  };

  const showConnectToggle = tool === ToolKind.Line || tool === ToolKind.Spline;
  const showNumericBar =
    tool === ToolKind.Point || tool === ToolKind.Line || tool === ToolKind.Spline;

  return (
    <div className="toolbar" role="toolbar" aria-label="제도 도구 모음">
      <div className="toolbar-group" role="group" aria-label="도구 선택">
        {TOOL_ITEMS.map((item) => (
          <button
            key={item.kind}
            type="button"
            className={`btn btn-sm${tool === item.kind ? ' btn-active' : ''}`}
            aria-pressed={tool === item.kind}
            title={item.hint}
            onClick={() => onSelectTool(item.kind)}
          >
            {item.label}
          </button>
        ))}
      </div>

      <div className="toolbar-divider" aria-hidden="true" />

      <div className="toolbar-group" role="group" aria-label="스냅 설정">
        <span className="toolbar-label">스냅:</span>
        <label className="checkbox-inline">
          <input
            type="checkbox"
            checked={snapSettings.endpoint}
            onChange={(e) => onUpdateSnap({ endpoint: e.target.checked })}
          />
          <span>끝점</span>
        </label>
        <label className="checkbox-inline">
          <input
            type="checkbox"
            checked={snapSettings.midpoint}
            onChange={(e) => onUpdateSnap({ midpoint: e.target.checked })}
          />
          <span>중점</span>
        </label>
        <label className="checkbox-inline">
          <input
            type="checkbox"
            checked={snapSettings.grid}
            onChange={(e) => onUpdateSnap({ grid: e.target.checked })}
          />
          <span>격자</span>
        </label>
      </div>

      {showConnectToggle && (
        <>
          <div className="toolbar-divider" aria-hidden="true" />
          <div className="toolbar-group" role="group" aria-label="점 연결 방식">
            <button
              type="button"
              className={`btn btn-sm${connectMode === 'connect' ? ' btn-active' : ''}`}
              aria-pressed={connectMode === 'connect'}
              title="기존 점을 클릭하면 같은 점을 공유해 연결합니다."
              onClick={() => onChangeConnectMode('connect')}
            >
              점 연결(공유)
            </button>
            <button
              type="button"
              className={`btn btn-sm${connectMode === 'align' ? ' btn-active' : ''}`}
              aria-pressed={connectMode === 'align'}
              title="기존 점 좌표에 맞추되 독립된 새 점을 만듭니다."
              onClick={() => onChangeConnectMode('align')}
            >
              단순 정렬(새 점)
            </button>
          </div>
        </>
      )}

      {showNumericBar && (
        <>
          <div className="toolbar-divider" aria-hidden="true" />
          <div className="toolbar-group" role="group" aria-label="수치 좌표 입력">
            <label className="toolbar-coord-label">
              <span>X</span>
              <input
                type="text"
                inputMode="decimal"
                className="field-input toolbar-coord-input"
                aria-label="새 점 X 좌표"
                value={xInput}
                onCompositionStart={() => { composingRef.current = true; }}
                onCompositionEnd={() => { composingRef.current = false; }}
                onChange={(e) => setXInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !isImeComposing(e, composingRef.current)) handlePlace();
                }}
              />
            </label>
            <label className="toolbar-coord-label">
              <span>Y</span>
              <input
                type="text"
                inputMode="decimal"
                className="field-input toolbar-coord-input"
                aria-label="새 점 Y 좌표"
                value={yInput}
                onCompositionStart={() => { composingRef.current = true; }}
                onCompositionEnd={() => { composingRef.current = false; }}
                onChange={(e) => setYInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !isImeComposing(e, composingRef.current)) handlePlace();
                }}
              />
            </label>
            <span className="field-unit">{unit}</span>
            <button
              type="button"
              className="btn btn-sm btn-primary"
              aria-label="좌표로 점 찍기"
              onClick={handlePlace}
            >
              점 찍기
            </button>
          </div>
        </>
      )}

      {tool === ToolKind.Spline && draftPointCount >= 2 && (
        <div className="toolbar-group">
          <button type="button" className="btn btn-sm btn-primary" onClick={onFinishDraft}>
            곡선 완료 ({draftPointCount}점)
          </button>
          <button type="button" className="btn btn-sm" onClick={onCancelDraft}>
            취소
          </button>
        </div>
      )}
    </div>
  );
}
