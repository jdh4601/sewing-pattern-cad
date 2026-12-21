import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import {
  ASSIST_KEY_STORAGE,
  loadAssistSettings,
  saveAssistSettings,
} from '../ui/assistSettings';
import { AssistSettings } from './AssistSettings';

describe('Task 30: AssistSettings (off by default, sessionStorage default, localStorage opt-in)', () => {
  beforeEach(() => {
    window.sessionStorage.clear();
    window.localStorage.clear();
  });

  it('defaults_toDisabledWithEmptyKey_andStoresKeyInSessionStorageByDefault', () => {
    const initial = loadAssistSettings();
    expect(initial).toEqual({ enabled: false, apiKey: '', persistKey: false });

    saveAssistSettings({ enabled: true, apiKey: 'sk-ant-session-test', persistKey: false });
    expect(window.sessionStorage.getItem(ASSIST_KEY_STORAGE)).toBe('sk-ant-session-test');
    expect(window.localStorage.getItem(ASSIST_KEY_STORAGE)).toBeNull();
  });

  it('moves_apiKeyToLocalStorage_onlyWhenUserTicksPersist_andClearsBothOnDelete', () => {
    const onSave = vi.fn();
    render(
      <AssistSettings
        settings={{ enabled: false, apiKey: '', persistKey: false }}
        onSave={onSave}
        onClose={vi.fn()}
      />,
    );

    fireEvent.click(screen.getByLabelText('영역 지정 자연어 수정 기능 켜기'));
    fireEvent.change(screen.getByLabelText('Claude API 키'), {
      target: { value: 'sk-ant-persist-123' },
    });
    fireEvent.click(screen.getByLabelText(/유지/));
    fireEvent.click(screen.getByRole('button', { name: '설정 저장' }));

    expect(onSave).toHaveBeenCalledWith({
      enabled: true,
      apiKey: 'sk-ant-persist-123',
      persistKey: true,
    });

    saveAssistSettings({ enabled: true, apiKey: 'sk-ant-persist-123', persistKey: true });
    expect(window.localStorage.getItem(ASSIST_KEY_STORAGE)).toBe('sk-ant-persist-123');
    expect(window.sessionStorage.getItem(ASSIST_KEY_STORAGE)).toBeNull();

    saveAssistSettings({ enabled: false, apiKey: '', persistKey: false });
    expect(window.localStorage.getItem(ASSIST_KEY_STORAGE)).toBeNull();
    expect(window.sessionStorage.getItem(ASSIST_KEY_STORAGE)).toBeNull();
  });
});
