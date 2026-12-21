import type { PatternDocument } from '../model/document';

export interface History {
  readonly past: readonly PatternDocument[];
  readonly present: PatternDocument;
  readonly future: readonly PatternDocument[];
  readonly transaction: PatternDocument | null;
}

export type Command = (document: PatternDocument) => PatternDocument;

export function createHistory(present: PatternDocument): History {
  return { past: [], present, future: [], transaction: null };
}

export function doCommand(history: History, command: Command | PatternDocument): History {
  const present = typeof command === 'function' ? command(history.present) : command;
  if (present === history.present) return history;
  if (history.transaction) return { ...history, present };
  return { past: [...history.past, history.present], present, future: [], transaction: null };
}

export function beginTransaction(history: History): History {
  return history.transaction ? history : { ...history, transaction: history.present };
}

export function cancelTransaction(history: History): History {
  if (!history.transaction) return history;
  return { ...history, present: history.transaction, transaction: null };
}

export function commitTransaction(history: History): History {
  return doCommand(cancelTransaction(history), history.present);
}

export function undo(history: History): History {
  if (history.transaction) return cancelTransaction(history);
  const present = history.past.at(-1);
  if (!present) return history;
  return { past: history.past.slice(0, -1), present, future: [...history.future, history.present], transaction: null };
}

export function redo(history: History): History {
  const present = history.future.at(-1);
  if (history.transaction || !present) return history;
  return { past: [...history.past, history.present], present, future: history.future.slice(0, -1), transaction: null };
}
