export const DEFAULT_BRIDGE_URL = 'http://127.0.0.1:8787';

export const ASSIST_ENABLED_STORAGE = 'sewing-pattern-cad:assist-enabled:v1';
export const ASSIST_BRIDGE_URL_STORAGE = 'sewing-pattern-cad:assist-bridge-url:v1';
export const ASSIST_BRIDGE_TOKEN_STORAGE = 'sewing-pattern-cad:assist-bridge-token:v1';

/** Legacy v0.2 API key storage keys, always purged on load (PRD R17 v0.3). */
export const LEGACY_API_KEY_STORAGE = 'sewing-pattern-cad:assist-api-key:v1';
export const LEGACY_PERSIST_STORAGE = 'sewing-pattern-cad:assist-persist-key:v1';

export interface AssistSettingsState {
  /** Off by default (PRD R17). */
  enabled: boolean;
  /** Local bridge URL, default http://127.0.0.1:8787. */
  bridgeUrl: string;
  /** One-time token printed by `npm run assist-bridge` (sessionStorage only). */
  token: string;
}

export const DEFAULT_ASSIST_SETTINGS: AssistSettingsState = {
  enabled: false,
  bridgeUrl: DEFAULT_BRIDGE_URL,
  token: '',
};

function clearLegacyApiKeyStorage(): void {
  try {
    window.localStorage.removeItem(LEGACY_API_KEY_STORAGE);
    window.localStorage.removeItem(LEGACY_PERSIST_STORAGE);
    window.localStorage.removeItem(ASSIST_ENABLED_STORAGE);
    window.sessionStorage.removeItem(LEGACY_API_KEY_STORAGE);
  } catch {
    // Ignore storage access errors in restricted privacy modes
  }
}

export function loadAssistSettings(): AssistSettingsState {
  if (typeof window === 'undefined') return DEFAULT_ASSIST_SETTINGS;
  clearLegacyApiKeyStorage();
  try {
    const enabled = window.sessionStorage.getItem(ASSIST_ENABLED_STORAGE) === '1';
    const bridgeUrl = window.sessionStorage.getItem(ASSIST_BRIDGE_URL_STORAGE) || DEFAULT_BRIDGE_URL;
    const token = window.sessionStorage.getItem(ASSIST_BRIDGE_TOKEN_STORAGE) ?? '';
    return { enabled, bridgeUrl, token };
  } catch {
    return DEFAULT_ASSIST_SETTINGS;
  }
}

export function saveAssistSettings(settings: AssistSettingsState): void {
  if (typeof window === 'undefined') return;
  clearLegacyApiKeyStorage();
  try {
    const url = settings.bridgeUrl.trim() || DEFAULT_BRIDGE_URL;
    const token = settings.token.trim();

    if (settings.enabled) {
      window.sessionStorage.setItem(ASSIST_ENABLED_STORAGE, '1');
    } else {
      window.sessionStorage.removeItem(ASSIST_ENABLED_STORAGE);
    }
    window.sessionStorage.setItem(ASSIST_BRIDGE_URL_STORAGE, url);
    if (token) {
      window.sessionStorage.setItem(ASSIST_BRIDGE_TOKEN_STORAGE, token);
    } else {
      window.sessionStorage.removeItem(ASSIST_BRIDGE_TOKEN_STORAGE);
    }
  } catch {
    // Ignore storage access errors in restricted privacy modes
  }
}
