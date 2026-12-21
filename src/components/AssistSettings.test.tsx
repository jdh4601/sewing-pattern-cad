import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import {
  ASSIST_BRIDGE_TOKEN_STORAGE,
  ASSIST_BRIDGE_URL_STORAGE,
  DEFAULT_BRIDGE_URL,
  LEGACY_API_KEY_STORAGE,
  LEGACY_PERSIST_STORAGE,
  loadAssistSettings,
  saveAssistSettings,
} from '../ui/assistSettings';
import { AssistSettings } from './AssistSettings';

describe('Task 34: AssistSettings (local bridge URL/token, sessionStorage only, health check)', () => {
  beforeEach(() => {
    window.sessionStorage.clear();
    window.localStorage.clear();
  });

  it('defaults_toDisabledWithDefaultBridgeUrl_andClearsLegacyApiKeysOnLoad', () => {
    window.localStorage.setItem(LEGACY_API_KEY_STORAGE, 'sk-ant-old-local');
    window.localStorage.setItem(LEGACY_PERSIST_STORAGE, '1');
    window.sessionStorage.setItem(LEGACY_API_KEY_STORAGE, 'sk-ant-old-session');

    const loaded = loadAssistSettings();
    expect(loaded).toEqual({
      enabled: false,
      bridgeUrl: DEFAULT_BRIDGE_URL,
      token: '',
    });
    expect(window.localStorage.getItem(LEGACY_API_KEY_STORAGE)).toBeNull();
    expect(window.localStorage.getItem(LEGACY_PERSIST_STORAGE)).toBeNull();
    expect(window.sessionStorage.getItem(LEGACY_API_KEY_STORAGE)).toBeNull();
  });

  it('stores_bridgeUrlAndTokenInSessionStorageOnly_neverLocalStorage', () => {
    saveAssistSettings({
      enabled: true,
      bridgeUrl: 'http://127.0.0.1:9000',
      token: 'tok-abc123',
    });

    expect(window.sessionStorage.getItem(ASSIST_BRIDGE_URL_STORAGE)).toBe('http://127.0.0.1:9000');
    expect(window.sessionStorage.getItem(ASSIST_BRIDGE_TOKEN_STORAGE)).toBe('tok-abc123');
    expect(window.localStorage.length).toBe(0);
    expect(loadAssistSettings()).toEqual({
      enabled: true,
      bridgeUrl: 'http://127.0.0.1:9000',
      token: 'tok-abc123',
    });
  });

  it('checks_bridgeHealthEndpoint_andSavesBridgeSettings', async () => {
    const onSave = vi.fn();
    const fakeFetch = vi.fn(async () => new Response(JSON.stringify({ ok: true }), { status: 200 }));

    render(
      <AssistSettings
        settings={{ enabled: false, bridgeUrl: DEFAULT_BRIDGE_URL, token: '' }}
        onSave={onSave}
        onClose={vi.fn()}
        fetchImpl={fakeFetch}
      />,
    );

    fireEvent.click(screen.getByLabelText('영역 지정 자연어 수정 켜기'));
    fireEvent.change(screen.getByLabelText('브리지 주소'), {
      target: { value: 'http://127.0.0.1:8787' },
    });
    fireEvent.change(screen.getByLabelText('브리지 토큰'), {
      target: { value: 'bridge-token-xyz' },
    });

    fireEvent.click(screen.getByRole('button', { name: '연결 확인' }));
    await waitFor(() => expect(screen.getByRole('status').textContent).toContain('연결됨'));
    expect(fakeFetch).toHaveBeenCalledWith(
      'http://127.0.0.1:8787/health',
      expect.objectContaining({ method: 'GET' }),
    );

    fireEvent.click(screen.getByRole('button', { name: '설정 저장' }));
    expect(onSave).toHaveBeenCalledWith({
      enabled: true,
      bridgeUrl: 'http://127.0.0.1:8787',
      token: 'bridge-token-xyz',
    });
  });

  it('reports_unreachableBridge_whenHealthCheckFails', async () => {
    const fakeFetch = vi.fn(async () => {
      throw new TypeError('Failed to fetch');
    });

    render(
      <AssistSettings
        settings={{ enabled: false, bridgeUrl: DEFAULT_BRIDGE_URL, token: 'tok' }}
        onSave={vi.fn()}
        onClose={vi.fn()}
        fetchImpl={fakeFetch}
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: '연결 확인' }));
    await waitFor(() => expect(screen.getByRole('alert').textContent).toContain('연결할 수 없습니다'));
  });
});
