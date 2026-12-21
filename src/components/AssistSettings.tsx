import { useState } from 'react';

import type { BridgeHealthResult } from '../ui/assistBridgeAdapter';
import { checkBridgeHealth } from '../ui/assistBridgeAdapter';
import type { AssistSettingsState } from '../ui/assistSettings';
import { DEFAULT_BRIDGE_URL } from '../ui/assistSettings';

interface AssistSettingsProps {
  settings: AssistSettingsState;
  onSave: (next: AssistSettingsState) => void;
  onClose: () => void;
  fetchImpl?: typeof fetch;
}

export function AssistSettings({
  settings,
  onSave,
  onClose,
  fetchImpl,
}: AssistSettingsProps) {
  const [enabled, setEnabled] = useState(settings.enabled);
  const [bridgeUrl, setBridgeUrl] = useState(settings.bridgeUrl || DEFAULT_BRIDGE_URL);
  const [token, setToken] = useState(settings.token);
  const [showToken, setShowToken] = useState(false);
  const [checking, setChecking] = useState(false);
  const [health, setHealth] = useState<BridgeHealthResult | null>(null);

  const handleCheckConnection = async () => {
    setChecking(true);
    setHealth(null);
    try {
      const result = await checkBridgeHealth(bridgeUrl, token, fetchImpl);
      setHealth(result);
    } finally {
      setChecking(false);
    }
  };

  const handleSave = () => {
    onSave({
      enabled,
      bridgeUrl: bridgeUrl.trim() || DEFAULT_BRIDGE_URL,
      token: token.trim(),
    });
    onClose();
  };

  return (
    <div className="modal-backdrop" role="presentation">
      <div className="modal-card" role="dialog" aria-modal="true" aria-label="자연어 수정 설정">
        <h2>자연어 수정 브리지 설정</h2>

        <label className="checkbox-inline">
          <input
            type="checkbox"
            checked={enabled}
            onChange={(e) => setEnabled(e.target.checked)}
          />
          <span>영역 지정 자연어 수정 켜기</span>
        </label>

        <div className="settings-field">
          <label className="inspector-label">
            <span>브리지 주소</span>
            <input
              type="text"
              className="field-input"
              aria-label="브리지 주소"
              placeholder={DEFAULT_BRIDGE_URL}
              value={bridgeUrl}
              onChange={(e) => {
                setBridgeUrl(e.target.value);
                setHealth(null);
              }}
            />
          </label>

          <label className="inspector-label">
            <span>토큰</span>
            <div className="field-row">
              <input
                type={showToken ? 'text' : 'password'}
                className="field-input field-name"
                aria-label="브리지 토큰"
                placeholder="npm run assist-bridge 출력 토큰"
                autoComplete="off"
                value={token}
                onChange={(e) => {
                  setToken(e.target.value);
                  setHealth(null);
                }}
              />
              <button
                type="button"
                className="btn btn-sm"
                aria-label={showToken ? '토큰 숨기기' : '토큰 표시'}
                onClick={() => setShowToken((v) => !v)}
              >
                {showToken ? '숨기기' : '표시'}
              </button>
            </div>
          </label>

          <div className="field-row">
            <button
              type="button"
              className="btn btn-sm"
              aria-label="연결 확인"
              disabled={checking}
              onClick={() => void handleCheckConnection()}
            >
              {checking ? '확인 중…' : '연결 확인'}
            </button>
            {health &&
              (health.ok ? (
                <span className="settings-health-ok" role="status">
                  {health.message}
                </span>
              ) : (
                <span className="field-error" role="alert">
                  {health.message}
                </span>
              ))}
          </div>
        </div>

        <p className="muted">
          터미널에서 <code>npm run assist-bridge</code> 실행 후 토큰을 넣으세요. 주소와 토큰은 이
          탭에만 임시 저장되며, 신체 치수 값은 전송되지 않습니다.
        </p>

        <div className="modal-actions">
          <button type="button" className="btn" aria-label="설정 닫기" onClick={onClose}>
            닫기
          </button>
          <button
            type="button"
            className="btn btn-primary"
            aria-label="설정 저장"
            onClick={handleSave}
          >
            저장
          </button>
        </div>
      </div>
    </div>
  );
}
