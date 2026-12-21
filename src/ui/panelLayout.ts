export const PANEL_LAYOUT_STORAGE_KEY = 'sewing-pattern-cad:panel-layout:v1';

export interface PanelLayoutState {
  leftCollapsed: boolean;
  rightCollapsed: boolean;
}

export const DEFAULT_PANEL_LAYOUT: PanelLayoutState = {
  leftCollapsed: false,
  rightCollapsed: false,
};

export function loadPanelLayout(): PanelLayoutState {
  if (typeof window === 'undefined') return DEFAULT_PANEL_LAYOUT;
  try {
    const raw = window.localStorage.getItem(PANEL_LAYOUT_STORAGE_KEY);
    if (!raw) return DEFAULT_PANEL_LAYOUT;
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return DEFAULT_PANEL_LAYOUT;
    const record = parsed as Record<string, unknown>;
    return {
      leftCollapsed: record.leftCollapsed === true,
      rightCollapsed: record.rightCollapsed === true,
    };
  } catch {
    return DEFAULT_PANEL_LAYOUT;
  }
}

export function savePanelLayout(layout: PanelLayoutState): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(PANEL_LAYOUT_STORAGE_KEY, JSON.stringify(layout));
  } catch {
    // Ignore storage access errors in restricted privacy modes
  }
}
