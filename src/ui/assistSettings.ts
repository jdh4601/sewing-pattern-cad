export const ASSIST_ENABLED_STORAGE = 'sewing-pattern-cad:assist-enabled:v1';
export const ASSIST_KEY_STORAGE = 'sewing-pattern-cad:assist-api-key:v1';
export const ASSIST_PERSIST_STORAGE = 'sewing-pattern-cad:assist-persist-key:v1';

export interface AssistSettingsState {
  /** Off by default (PRD R17). */
  enabled: boolean;
  /** User's Claude API key; stored in sessionStorage by default, localStorage only if persistKey is true. */
  apiKey: string;
  persistKey: boolean;
}

export const DEFAULT_ASSIST_SETTINGS: AssistSettingsState = {
  enabled: false,
  apiKey: '',
  persistKey: false,
};

export function loadAssistSettings(): AssistSettingsState {
  if (typeof window === 'undefined') return DEFAULT_ASSIST_SETTINGS;
  try {
    const persistedFlag = window.localStorage.getItem(ASSIST_PERSIST_STORAGE) === '1';
    const localKey = window.localStorage.getItem(ASSIST_KEY_STORAGE);
    const sessionKey = window.sessionStorage.getItem(ASSIST_KEY_STORAGE);
    const persistKey = persistedFlag || localKey !== null;
    const apiKey = persistKey ? (localKey ?? '') : (sessionKey ?? '');

    const enabled =
      window.sessionStorage.getItem(ASSIST_ENABLED_STORAGE) === '1' ||
      (persistKey && window.localStorage.getItem(ASSIST_ENABLED_STORAGE) === '1');

    return { enabled, apiKey, persistKey };
  } catch {
    return DEFAULT_ASSIST_SETTINGS;
  }
}

export function saveAssistSettings(settings: AssistSettingsState): void {
  if (typeof window === 'undefined') return;
  try {
    const trimmedKey = settings.apiKey.trim();
    window.sessionStorage.removeItem(ASSIST_KEY_STORAGE);
    window.localStorage.removeItem(ASSIST_KEY_STORAGE);
    window.sessionStorage.removeItem(ASSIST_ENABLED_STORAGE);
    window.localStorage.removeItem(ASSIST_ENABLED_STORAGE);
    window.localStorage.removeItem(ASSIST_PERSIST_STORAGE);

    if (settings.persistKey && trimmedKey) {
      window.localStorage.setItem(ASSIST_PERSIST_STORAGE, '1');
      window.localStorage.setItem(ASSIST_KEY_STORAGE, trimmedKey);
      if (settings.enabled) {
        window.localStorage.setItem(ASSIST_ENABLED_STORAGE, '1');
      }
      return;
    }

    if (trimmedKey) {
      window.sessionStorage.setItem(ASSIST_KEY_STORAGE, trimmedKey);
    }
    if (settings.enabled) {
      window.sessionStorage.setItem(ASSIST_ENABLED_STORAGE, '1');
    }
  } catch {
    // Ignore storage access errors in restricted privacy modes
  }
}
