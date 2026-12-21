import { useState } from 'react';

interface PrintHelpProps {
  onClose: () => void;
}

export function PrintHelp({ onClose }: PrintHelpProps) {
  const [measuredWidth, setMeasuredWidth] = useState('');
  const [measuredHeight, setMeasuredHeight] = useState('');

  const w = Number(measuredWidth.trim());
  const h = Number(measuredHeight.trim());
  const hasMeasurements =
    measuredWidth.trim() !== '' &&
    measuredHeight.trim() !== '' &&
    Number.isFinite(w) &&
    Number.isFinite(h);
  const withinTolerance =
    hasMeasurements && Math.abs(w - 100) <= 0.5 && Math.abs(h - 100) <= 0.5;

  return (
    <div className="modal-backdrop" role="presentation">
      <div className="modal-card" role="dialog" aria-modal="true" aria-label="실물 크기 인쇄 안내">
        <h2>실물 크기 인쇄 안내 및 실측 확인</h2>

        <ol className="guide-list">
          <li>
            <strong>인쇄 배율 100% 고정:</strong> Mac 미리보기(Preview) 또는 Chrome 인쇄 창에서
            ‘크기 조절: 100%’를 선택하고 ‘용지에 맞춤 / 자동 확대·축소’를 해제하세요.
          </li>
          <li>
            <strong>A4 분할본 조립:</strong> 각 페이지 가장자리의 10 mm 겹침 영역과 모서리 맞춤
            표시(+)를 겹쳐 테이프로 고정하세요.
          </li>
          <li>
            <strong>100 mm 기준선 실측:</strong> 출력된 종이 위 가로·세로 100 mm 기준선을 자로
            직접 재어 <strong>100 ± 0.5 mm</strong> 이내인지 확인하세요.
          </li>
        </ol>

        <div className="print-check-box">
          <strong>파일 치수 vs 프린터 실측 구분</strong>
          <p className="muted">
            PDF 파일 내부 좌표가 100 mm여도 프린터 드라이버나 용지 설정에 따라 실제 인쇄 크기가
            달라질 수 있습니다. 아래에 자로 잰 값을 입력해 실측 여부를 확인하세요.
          </p>
          <div className="field-row">
            <label className="inspector-inline-label">
              <span>가로 기준선 (mm)</span>
              <input
                type="text"
                inputMode="decimal"
                className="field-input field-number"
                aria-label="가로 기준선 실측값 (mm)"
                placeholder="100.0"
                value={measuredWidth}
                onChange={(e) => setMeasuredWidth(e.target.value)}
              />
            </label>
            <label className="inspector-inline-label">
              <span>세로 기준선 (mm)</span>
              <input
                type="text"
                inputMode="decimal"
                className="field-input field-number"
                aria-label="세로 기준선 실측값 (mm)"
                placeholder="100.0"
                value={measuredHeight}
                onChange={(e) => setMeasuredHeight(e.target.value)}
              />
            </label>
          </div>
          <p className="print-check-status" role="status">
            {!hasMeasurements
              ? '상태: 실측 미검증 (프린터로 출력한 뒤 자로 잰 값을 입력하세요.)'
              : withinTolerance
                ? `상태: 실측 합격 (가로 ${w} mm, 세로 ${h} mm — 100 ± 0.5 mm 이내)`
                : `상태: 허용 오차 초과 (가로 ${w} mm, 세로 ${h} mm — 인쇄 배율 100% 설정을 다시 확인하세요.)`}
          </p>
        </div>

        <div className="modal-actions">
          <button type="button" className="btn btn-primary" aria-label="인쇄 안내 닫기" onClick={onClose}>
            확인
          </button>
        </div>
      </div>
    </div>
  );
}
