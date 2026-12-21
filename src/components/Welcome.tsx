import { useState } from 'react';

export const WELCOME_DISMISSED_KEY = 'sewing-pattern-cad:welcome-dismissed:v1';

interface WelcomeProps {
  onStartPractice: () => void;
  onStartBlank: () => void;
  onClose: (dontShowAgain: boolean) => void;
}

export function shouldShowWelcomeOnStart(): boolean {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return false;
    return window.localStorage.getItem(WELCOME_DISMISSED_KEY) !== '1';
  } catch {
    return false;
  }
}

export function persistWelcomeDismissed(dismissed: boolean): void {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      if (dismissed) window.localStorage.setItem(WELCOME_DISMISSED_KEY, '1');
      else window.localStorage.removeItem(WELCOME_DISMISSED_KEY);
    }
  } catch {
    // Ignore storage restriction errors in private browsing
  }
}

export function Welcome({ onStartPractice, onStartBlank, onClose }: WelcomeProps) {
  const [dontShowAgain, setDontShowAgain] = useState(false);

  return (
    <div className="modal-backdrop" role="presentation">
      <div className="modal-card modal-wide" role="dialog" aria-modal="true" aria-label="sewing-pattern-cad 시작 안내">
        <h2>sewing-pattern-cad 시작 안내</h2>
        <p>
          치수가 바뀌어도 손으로 다듬은 선과 수식의 관계를 유지하는 Mac용 웹 패턴 CAD입니다.
          모든 계산과 파일 처리는 브라우저 안에서만 실행되며, 도면과 신체 치수를 외부로 전송하지
          않습니다.
        </p>

        <div className="welcome-section">
          <strong>핵심 시나리오 따라 해 보기 (고무줄 치마 연습 패턴)</strong>
          <ol className="guide-list">
            <li>
              <strong>연습 패턴 열기:</strong> 엉덩이둘레 960, 전체여유량 80으로 앞판·뒤판
              엉덩이선 폭이 <code>(엉덩이둘레 + 전체여유량) / 4</code> = <strong>260 mm</strong>로
              계산됩니다.
            </li>
            <li>
              <strong>앞판 옆선 +5 mm 직접 보정:</strong> 앞판 엉덩이 옆점(◇ 수식점)을 바깥으로
              5 mm 드래그하면 속성창에 ‘수식값 260 · 보정 +5 · 결과 <strong>265 mm</strong>’가
              표시되고 ◆+ 보정점으로 바뀝니다.
            </li>
            <li>
              <strong>복제 후 둘레 1,000 mm로 변경:</strong> 왼쪽 조각 패널에서 <em>복제</em>를
              누르고 엉덩이둘레를 1,000으로 바꾸면 앞판은 <strong>275 mm</strong>, 뒤판은 270 mm로
              수정량이 유지됩니다.
            </li>
            <li>
              <strong>비교·저장·출력:</strong> 오른쪽 ‘두 선 길이 비교’로 앞·뒤 옆선 차이를
              확인하고, <code>.pattern.json</code> 저장 또는 DXF / 100% 실물 크기 PDF로
              내보냅니다. (보정 초기화 후 ⌘Z로 복원 가능)
            </li>
          </ol>
        </div>

        <div className="welcome-legend" aria-label="점 상태 기호 안내">
          <span className="badge state-free">○ 자유점</span>
          <span className="badge state-formula">◇ 수식점</span>
          <span className="badge state-corrected">◆+ 보정점</span>
          <span className="muted">지원 범위: Mac Safari · Chrome (연습용 예제 · 시접 미포함)</span>
        </div>

        <label className="checkbox-inline">
          <input
            type="checkbox"
            checked={dontShowAgain}
            onChange={(e) => setDontShowAgain(e.target.checked)}
          />
          <span>다음부터 이 안내를 자동으로 열지 않기</span>
        </label>

        <div className="modal-actions">
          <button
            type="button"
            className="btn"
            aria-label="빈 도면으로 시작하기"
            onClick={() => {
              persistWelcomeDismissed(dontShowAgain);
              onStartBlank();
            }}
          >
            빈 도면으로 시작
          </button>
          <button
            type="button"
            className="btn"
            aria-label="기본 도면으로 계속"
            onClick={() => {
              persistWelcomeDismissed(dontShowAgain);
              onClose(dontShowAgain);
            }}
          >
            현재 도면 유지
          </button>
          <button
            type="button"
            className="btn btn-primary"
            aria-label="연습 패턴으로 시작하기"
            onClick={() => {
              persistWelcomeDismissed(dontShowAgain);
              onStartPractice();
            }}
          >
            연습 패턴(치마)으로 시작
          </button>
        </div>
      </div>
    </div>
  );
}
