import type { PatternDocument, Result } from '../model/document';
import { parseDocument, serializeDocument } from './format';
import type { FileError } from './import';

export interface RecoveryStorage {
  read(): Promise<string | null>;
  /** Replace atomically. Failure must leave the previous snapshot intact. */
  write(json: string): Promise<void>;
}

export type RecoveryError = FileError | {
  code: 'quota' | 'write-failed' | 'read-failed';
  message: string;
  cause: unknown;
};

export class MemoryRecoveryStorage implements RecoveryStorage {
  private snapshot: string | null = null;

  async read() { return this.snapshot; }
  async write(json: string) { this.snapshot = json; }
}

export async function loadRecovery(
  storage: RecoveryStorage,
): Promise<Result<PatternDocument | null, RecoveryError>> {
  try {
    const json = await storage.read();
    return json === null ? { ok: true, value: null } : parseDocument(json);
  } catch (cause) {
    return { ok: false, error: { code: 'read-failed', message: '복구본을 읽을 수 없습니다.', cause } };
  }
}

export async function saveRecovery(
  storage: RecoveryStorage, doc: PatternDocument,
): Promise<Result<void, RecoveryError>> {
  try {
    const json = serializeDocument(doc);
    const verified = parseDocument(json);
    if (!verified.ok) return verified;
    await storage.write(json);
    return { ok: true, value: undefined };
  } catch (cause) {
    if (typeof cause === 'object' && cause && 'name' in cause && cause.name === 'QuotaExceededError') {
      return { ok: false, error: { code: 'quota', message: '저장 공간이 부족합니다.', cause } };
    }
    return { ok: false, error: { code: 'write-failed', message: '자동 저장에 실패했습니다.', cause } };
  }
}

const store = 'snapshots';
const key = 'last-valid';

export class IndexedDBRecoveryStorage implements RecoveryStorage {
  private readonly factory: IDBFactory;
  private readonly name: string;

  constructor(factory: IDBFactory, name = 'sewing-pattern-cad-recovery') {
    this.factory = factory;
    this.name = name;
  }

  private open(): Promise<IDBDatabase> {
    return new Promise((resolve, reject) => {
      const request = this.factory.open(this.name, 1);
      let blocked = false;
      request.onupgradeneeded = () => request.result.createObjectStore(store);
      request.onerror = () => reject(request.error);
      request.onblocked = () => {
        blocked = true;
        reject(new Error('다른 탭에서 복구본을 사용 중입니다.'));
      };
      request.onsuccess = () => {
        if (blocked) request.result.close();
        else resolve(request.result);
      };
    });
  }

  private async run<T>(mode: IDBTransactionMode, action: (table: IDBObjectStore) => IDBRequest<T>): Promise<T> {
    const db = await this.open();
    try {
      return await new Promise<T>((resolve, reject) => {
        const transaction = db.transaction(store, mode);
        const request = action(transaction.objectStore(store));
        transaction.onabort = () => reject(transaction.error ?? request.error);
        // Success of the put request alone does not guarantee a durable commit.
        transaction.oncomplete = () => resolve(request.result);
      });
    } finally {
      db.close();
    }
  }

  async read(): Promise<string | null> {
    const data: unknown = await this.run('readonly', table => table.get(key));
    if (data === undefined) return null;
    if (typeof data !== 'string') throw new Error('복구본 형식이 올바르지 않습니다.');
    return data;
  }

  async write(json: string): Promise<void> {
    await this.run('readwrite', table => table.put(json, key));
  }
}
