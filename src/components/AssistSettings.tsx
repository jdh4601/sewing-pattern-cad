import { useState } from 'react';

import type { AssistSettingsState } from '../ui/assistSettings';

interface AssistSettingsProps {
  settings: AssistSettingsState;
  onSave: (next: AssistSettingsState) => void;
  onClose: () => void;
}

export function AssistSettings({ settings, onSave, onClose }: AssistSettingsProps) {
  const [enabled, setEnabled] = useState(settings.enabled);
  const [apiKey, setApiKey] = useState(settings.apiKey);
  const [persistKey, setPersistKey] = useState(settings.persistKey);
  const [showKey, setShowKey] = useState(false);

  const handleSave = () => {
    onSave({
      enabled,
      apiKey: apiKey.trim(),
      persistKey,
    });
    onClose();
  };

  const handleClearKey = () => {
    setApiKey('');
    setEnabled(false);
    setPersistKey(false);
  };

  return (
    <div className="modal-backdrop" role="presentation">
      <div className="modal-card" role="dialog" aria-modal="true" aria-label="자연어 수정 설정">
        <h2>영역 지정 자연어 수정 설정</h2>

        <label className="checkbox-inline">
          <input
            type="checkbox"
            checked={enabled}
            onChange={(e) => setEnabled(e.target.checked)}
          />
          <span>영역 지정 자연어 수정 기능 켜기</span>
        </label>

        <div className="settings-field">
          <label className="inspector-label">
            <span>Claude API 키</span>
            <div className="field-row">
              <input
                type={showKey ? 'text' : 'password'}
                className="field-input field-name"
                aria-label="Claude API 키"
                placeholder="sk-ant-..."
                autoComplete="off"
                value={apiKey}
                onChange={(e) => setApiKey(e.target.value)}
              />
              <button
                type="button"
                className="btn btn-sm"
                aria-label={showKey ? '키 숨기기' : '키 표시'}
                onClick={() => setShowKey((v) => !v)}
              >
                {showKey ? '숨기기' : '표시'}
              </button>
              <button
                type="button"
                className="btn btn-sm"
                aria-label="API 키 삭제"
                onClick={handleClearKey}
              >
                키 삭제
              </button>
            </div>
          </label>
        </div>

        <label className="checkbox-inline">
          <input
            type="checkbox"
            checked={persistKey}
            onChange={(e) => setPersistKey(e.target.checked)}
          />
          <span>브라우저를 닫아도 API 키 유지 (해제 시 탭을 닫으면 자동 삭제)</span>
        </label>

        <div className="print-check-box">
          <strong>개인정보 및 로컬 처리 안내</strong>
          <p className="muted">
            기본값은 꺼짐입니다. API 키는 이 브라우저에만 저장되며 별도 서버로 보내지 않습니다.
            요청 시에는 선택한 후보 요소의 이름·종류·역할·조각 이름·보정값과 요청 문장만 전송되며,
            치수표의 신체 치수 값은 포함되지 않습니다. 기능이 꺼져 있거나 키가 없어도 기존 패턴
            편집·저장·출력 기능은 모두 그대로 사용할 수 있습니다.
          </p>
        </div>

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
