import { beforeEach, describe, expect, it, vi } from 'vitest';

import {
  ASSIST_BRIDGE_TOKEN_STORAGE,
  ASSIST_BRIDGE_URL_STORAGE,
  DEFAULT_BRIDGE_URL,
  loadAssistSettings,
} from './assistSettings';

describe('Task 34b: Dock launcher URL hash bridge-token & bridge-url ingestion', () => {
  beforeEach(() => {
    window.sessionStorage.clear();
    window.localStorage.clear();
    window.history.replaceState(null, '', '/');
  });

  it('imports_bridgeTokenAndLocalhostUrlFromHash_intoSessionStorage_andClearsHash', () => {
    window.history.replaceState(
      null,
      '',
      '/?mode=demo#bridge-token=dock-tok-999&bridge-url=http%3A%2F%2Flocalhost%3A9123',
    );
    const replaceSpy = vi.spyOn(window.history, 'replaceState');

    const loaded = loadAssistSettings();

    expect(loaded).toEqual({
      enabled: true,
      bridgeUrl: 'http://localhost:9123',
      token: 'dock-tok-999',
    });
    expect(window.sessionStorage.getItem(ASSIST_BRIDGE_TOKEN_STORAGE)).toBe('dock-tok-999');
    expect(window.sessionStorage.getItem(ASSIST_BRIDGE_URL_STORAGE)).toBe('http://localhost:9123');
    expect(window.localStorage.length).toBe(0);
    expect(window.location.hash).toBe('');
    expect(replaceSpy).toHaveBeenCalledWith(null, '', '/?mode=demo');

    // Subsequent call (e.g. React StrictMode double-init) keeps the imported session settings.
    expect(loadAssistSettings()).toEqual({
      enabled: true,
      bridgeUrl: 'http://localhost:9123',
      token: 'dock-tok-999',
    });

    replaceSpy.mockRestore();
  });

  it('accepts_127001Url_andIgnoresRemoteOrMalformedUrls_whileStillClearingHash', () => {
    for (const badUrl of [
      'https://evil.example.com/api',
      'https://127.0.0.1:8787',
      'http://user:pass@localhost:8787',
      'not-a-url',
    ]) {
      window.sessionStorage.clear();
      window.history.replaceState(
        null,
        '',
        `/#bridge-token=valid-tok&bridge-url=${encodeURIComponent(badUrl)}`,
      );

      const loaded = loadAssistSettings();
      expect(loaded).toEqual({
        enabled: true,
        bridgeUrl: DEFAULT_BRIDGE_URL,
        token: 'valid-tok',
      });
      expect(window.location.hash).toBe('');
    }

    window.sessionStorage.clear();
    window.history.replaceState(
      null,
      '',
      '/#bridge-token=valid-tok-2&bridge-url=http%3A%2F%2F127.0.0.1%3A8888%2F',
    );
    const loadedLoopback = loadAssistSettings();
    expect(loadedLoopback).toEqual({
      enabled: true,
      bridgeUrl: 'http://127.0.0.1:8888',
      token: 'valid-tok-2',
    });
    expect(window.location.hash).toBe('');
  });

  it('ignores_emptyOrMalformedToken_andLeavesUnrelatedHashUntouched', () => {
    window.history.replaceState(null, '', '/#bridge-token=%20%20');
    const bad = loadAssistSettings();
    expect(bad).toEqual({ enabled: false, bridgeUrl: DEFAULT_BRIDGE_URL, token: '' });
    expect(window.location.hash).toBe('');

    window.history.replaceState(null, '', '/#unrelated-anchor');
    const replaceSpy = vi.spyOn(window.history, 'replaceState');
    const unrelated = loadAssistSettings();
    expect(unrelated).toEqual({ enabled: false, bridgeUrl: DEFAULT_BRIDGE_URL, token: '' });
    expect(window.location.hash).toBe('#unrelated-anchor');
    expect(replaceSpy).not.toHaveBeenCalled();

    replaceSpy.mockRestore();
  });
});
