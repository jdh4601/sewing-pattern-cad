import { describe, expect, it } from 'vitest';
import { loadRecovery, saveRecovery, type RecoveryStorage } from '../../src/core/recovery';
import { createSquareDocument } from '../../src/model/samples';

function recoveryStore() {
  let contents: string | null = null;
  let quotaExceeded = false;

  function adapter(): RecoveryStorage {
    return {
      async read() { return contents; },
      async write(json) {
        if (quotaExceeded) throw new DOMException('Storage is full', 'QuotaExceededError');
        contents = json;
      },
    };
  }

  return {
    adapter,
    exhaustQuota() { quotaExceeded = true; },
  };
}

describe('automatic recovery snapshots', () => {
  it('restores the saved document through a fresh storage adapter', async () => {
    const store = recoveryStore();
    const document = createSquareDocument();
    document.meta.title = '복구할 도면';
    expect(await loadRecovery(store.adapter())).toEqual({ ok: true, value: null });
    expect(await saveRecovery(store.adapter(), document)).toMatchObject({ ok: true });
    expect(await loadRecovery(store.adapter())).toEqual({ ok: true, value: document });
  });

  it('reports quota failure and leaves the last normal bytes recoverable', async () => {
    const store = recoveryStore();
    const document = createSquareDocument();
    expect(await saveRecovery(store.adapter(), document)).toMatchObject({ ok: true });
    const previous = await store.adapter().read();
    const pending = { ...document, meta: { ...document.meta, title: '보류 중인 수정' } };
    store.exhaustQuota();

    expect(await saveRecovery(store.adapter(), pending)).toMatchObject({
      ok: false, error: { code: 'quota' },
    });
    expect(await store.adapter().read()).toBe(previous);
    expect(await loadRecovery(store.adapter())).toEqual({ ok: true, value: document });
    expect(pending.meta.title).toBe('보류 중인 수정');
  });

  it('rejects corrupt recovery bytes and leaves them in storage for diagnosis', async () => {
    const storage = recoveryStore().adapter();
    const broken = '{"format":"sewing-pattern-cad","version":1';
    await storage.write(broken);
    expect(await loadRecovery(storage)).toMatchObject({ ok: false, error: { code: 'invalid-json' } });
    expect(await storage.read()).toBe(broken);
  });

  it('keeps the valid recovery after an edit introduces a missing reference', async () => {
    const storage = recoveryStore().adapter();
    const document = createSquareDocument();
    expect(await saveRecovery(storage, document)).toMatchObject({ ok: true });
    const broken = { ...document, points: document.points.filter(({ id }) => id !== 'p1') };
    expect(await saveRecovery(storage, broken)).toMatchObject({
      ok: false, error: { code: 'invalid-document' },
    });
    expect(await loadRecovery(storage)).toEqual({ ok: true, value: document });
  });
});
