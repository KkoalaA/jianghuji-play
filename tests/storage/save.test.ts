import { describe, expect, it } from 'vitest';
import { getThemesBySpace } from '../../src/content/index.ts';
import { createFreshState } from '../../src/core/unpack.ts';
import { getStorageKey, loadSave, persistSave } from '../../src/storage/save.ts';
import type { StorageAdapter } from '../../src/storage/save.ts';

function createMemoryStorage(): StorageAdapter & { entries: () => Record<string, string> } {
  const map = new Map<string, string>();
  return {
    getItem: (key) => map.get(key) ?? null,
    setItem: (key, value) => {
      map.set(key, value);
    },
    removeItem: (key) => {
      map.delete(key);
    },
    entries: () => Object.fromEntries(map.entries()),
  };
}

describe('storage isolation & corruption guard', () => {
  const demoThemes = getThemesBySpace('demo');
  const t0 = 1_700_000_000_000;

  it('isolates demo and main namespaces completely', () => {
    const storage = createMemoryStorage();
    expect(getStorageKey('demo')).toBe('jianghu.demo.v1');
    expect(getStorageKey('main')).toBe('jianghu.main.v1');

    const demoState = { ...createFreshState('demo', demoThemes, t0), cash: 555 };
    const mainState = { ...createFreshState('main', [], t0), cash: 999 };
    expect(persistSave(storage, demoState, { frozen: false }).ok).toBe(true);
    expect(persistSave(storage, mainState, { frozen: false }).ok).toBe(true);

    expect(loadSave(storage, 'demo', demoThemes, t0).state.cash).toBe(555);
    expect(loadSave(storage, 'main', [], t0).state.cash).toBe(999);
  });

  it('backs up corrupt JSON, preserves original key, and freezes auto-writes', () => {
    const storage = createMemoryStorage();
    const key = getStorageKey('demo');
    const brokenRaw = '{not-valid-json';
    storage.setItem(key, brokenRaw);

    const loaded = loadSave(storage, 'demo', demoThemes, t0);
    expect(loaded.status).toBe('corrupt');
    expect(loaded.frozen).toBe(true);
    if (loaded.status === 'corrupt') {
      expect(loaded.backupKey).toBe(`${key}.corrupt.${t0}`);
      expect(storage.getItem(loaded.backupKey!)).toBe(brokenRaw);
    }
    expect(storage.getItem(key)).toBe(brokenRaw);

    const attempt = persistSave(storage, loaded.state, { frozen: loaded.frozen });
    expect(attempt).toEqual({ ok: false, reason: 'frozen' });
    expect(storage.getItem(key)).toBe(brokenRaw);
  });

  it('rejects unsupported schemaVersion or malformed payload and freezes writes', () => {
    const storage = createMemoryStorage();
    const key = getStorageKey('demo');
    const futureRaw = JSON.stringify({ schemaVersion: 99, space: 'demo' });
    storage.setItem(key, futureRaw);

    const loaded = loadSave(storage, 'demo', demoThemes, t0);
    expect(loaded.status).toBe('corrupt');
    expect(loaded.frozen).toBe(true);
    expect(storage.getItem(key)).toBe(futureRaw);
  });
});
