import type { Vec2 } from '../model/document';

export type ShortcutCommand =
  | { kind: 'undo' }
  | { kind: 'redo' }
  | { kind: 'escape' }
  | { kind: 'delete' }
  | { kind: 'nudge'; delta: Vec2 };

export interface ShortcutKeyEvent {
  key: string;
  metaKey: boolean;
  ctrlKey: boolean;
  shiftKey: boolean;
  isComposing: boolean;
  keyCode?: number;
  targetTagName?: string;
  targetContentEditable?: boolean;
}

const EDITABLE_TAGS = new Set(['INPUT', 'TEXTAREA', 'SELECT']);

export function isEditableTarget(tagName?: string, contentEditable?: boolean): boolean {
  if (contentEditable) return true;
  if (!tagName) return false;
  return EDITABLE_TAGS.has(tagName.toUpperCase());
}

/**
 * Resolves global editor keyboard shortcuts on Mac (⌘Z, ⇧⌘Z, Esc, arrows, delete).
 * Never fires during IME composition or when focus is inside a text input.
 */
export function resolveShortcutCommand(event: ShortcutKeyEvent): ShortcutCommand | null {
  if (event.isComposing || event.keyCode === 229) {
    return null;
  }
  if (isEditableTarget(event.targetTagName, event.targetContentEditable)) {
    return null;
  }

  const lowerKey = event.key.toLowerCase();
  const cmdOrCtrl = event.metaKey || event.ctrlKey;

  if (cmdOrCtrl && lowerKey === 'z') {
    return event.shiftKey ? { kind: 'redo' } : { kind: 'undo' };
  }
  if (cmdOrCtrl && lowerKey === 'y') {
    return { kind: 'redo' };
  }
  if (event.key === 'Escape') {
    return { kind: 'escape' };
  }
  if (event.key === 'Backspace' || event.key === 'Delete') {
    return { kind: 'delete' };
  }

  const step = event.shiftKey ? 5 : 1;
  switch (event.key) {
    case 'ArrowLeft':
      return { kind: 'nudge', delta: { x: -step, y: 0 } };
    case 'ArrowRight':
      return { kind: 'nudge', delta: { x: step, y: 0 } };
    case 'ArrowUp':
      return { kind: 'nudge', delta: { x: 0, y: -step } };
    case 'ArrowDown':
      return { kind: 'nudge', delta: { x: 0, y: step } };
    default:
      return null;
  }
}

export function fromDomKeyboardEvent(event: KeyboardEvent): ShortcutCommand | null {
  const target = event.target as HTMLElement | null;
  return resolveShortcutCommand({
    key: event.key,
    metaKey: event.metaKey,
    ctrlKey: event.ctrlKey,
    shiftKey: event.shiftKey,
    isComposing: event.isComposing,
    keyCode: event.keyCode,
    targetTagName: target?.tagName,
    targetContentEditable: target?.isContentEditable,
  });
}
