import { FINISHES } from '../content/types.ts';
import type { SaveSpace, ThemeManifest } from '../content/types.ts';
import type { SaveState } from '../core/types.ts';
import { createFreshState } from '../core/unpack.ts';

export const CURRENT_SCHEMA_VERSION = 1;

const FINISH_SET = new Set<string>(FINISHES);

export interface StorageAdapter {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export type LoadResult =
  | { status: 'fresh'; frozen: false; state: SaveState }
  | { status: 'ok'; frozen: false; state: SaveState }
  | {
      status: 'corrupt';
      frozen: true;
      backupKey: string | null;
      error: string;
      state: SaveState;
    };

export type PersistResult =
  | { ok: true }
  | { ok: false; reason: 'frozen' | 'storage_error'; error?: string };

export function getStorageKey(space: SaveSpace): string {
  return space === 'demo' ? 'jianghu.demo.v1' : 'jianghu.main.v1';
}

function isPlainObject(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

function isValidFiniteNonNeg(v: unknown): v is number {
  return typeof v === 'number' && Number.isFinite(v) && v >= 0;
}

export function validateSaveState(
  value: unknown,
  expectedSpace: SaveSpace,
): value is SaveState {
  if (!isPlainObject(value)) return false;
  if (value.schemaVersion !== CURRENT_SCHEMA_VERSION) return false;
  if (value.space !== expectedSpace) return false;
  if (!isValidFiniteNonNeg(value.cash)) return false;
  if (!isValidFiniteNonNeg(value.lastCollectedAt)) return false;
  if (!isValidFiniteNonNeg(value.openedPacks)) return false;
  if (typeof value.chosenThemeId !== 'string') return false;
  if (!isPlainObject(value.chosenPackByTheme)) return false;

  if (!Array.isArray(value.book)) return false;
  for (const card of value.book) {
    if (!isPlainObject(card)) return false;
    if (
      typeof card.themeId !== 'string' ||
      typeof card.characterId !== 'string' ||
      typeof card.artId !== 'string' ||
      typeof card.finish !== 'string' ||
      !FINISH_SET.has(card.finish) ||
      !isValidFiniteNonNeg(card.obtainedAt)
    ) {
      return false;
    }
  }

  if (!isPlainObject(value.display)) return false;
  for (const pref of Object.values(value.display)) {
    if (!isPlainObject(pref)) return false;
    if (
      typeof pref.artId !== 'string' ||
      typeof pref.finish !== 'string' ||
      !FINISH_SET.has(pref.finish)
    ) {
      return false;
    }
  }

  if (value.pending !== null) {
    const p = value.pending;
    if (!isPlainObject(p)) return false;
    if (
      typeof p.txId !== 'string' ||
      typeof p.themeId !== 'string' ||
      typeof p.packId !== 'string' ||
      !Number.isInteger(p.count) ||
      (p.count as number) < 1 ||
      !Number.isInteger(p.cardsPerPack) ||
      (p.cardsPerPack as number) < 1 ||
      typeof p.ripped !== 'boolean' ||
      !Number.isInteger(p.pos) ||
      (p.pos as number) < 0 ||
      typeof p.finished !== 'boolean' ||
      !isValidFiniteNonNeg(p.relationsBefore) ||
      !isValidFiniteNonNeg(p.scenesBefore) ||
      !isValidFiniteNonNeg(p.createdAt) ||
      !Array.isArray(p.items)
    ) {
      return false;
    }
    if ((p.pos as number) > p.items.length) return false;
    for (const item of p.items) {
      if (!isPlainObject(item)) return false;
      if (
        typeof item.themeId !== 'string' ||
        typeof item.characterId !== 'string' ||
        typeof item.artId !== 'string' ||
        typeof item.finish !== 'string' ||
        !FINISH_SET.has(item.finish) ||
        typeof item.revealed !== 'boolean'
      ) {
        return false;
      }
    }
  }

  return true;
}

export function migrateSave(raw: unknown, expectedSpace: SaveSpace): SaveState | null {
  if (!isPlainObject(raw)) return null;
  if (raw.schemaVersion === CURRENT_SCHEMA_VERSION) {
    return validateSaveState(raw, expectedSpace) ? raw : null;
  }
  // Future forward-only migrations go here.
  return null;
}

export function loadSave(
  adapter: StorageAdapter,
  space: SaveSpace,
  themes: readonly ThemeManifest[],
  now: number,
): LoadResult {
  const key = getStorageKey(space);
  let rawText: string | null = null;
  try {
    rawText = adapter.getItem(key);
  } catch (err) {
    return {
      status: 'corrupt',
      frozen: true,
      backupKey: null,
      error: err instanceof Error ? err.message : '无法读取本地存档',
      state: createFreshState(space, themes, now),
    };
  }

  if (rawText === null) {
    return {
      status: 'fresh',
      frozen: false,
      state: createFreshState(space, themes, now),
    };
  }

  try {
    const parsed: unknown = JSON.parse(rawText);
    const migrated = migrateSave(parsed, space);
    if (migrated) {
      return {
        status: 'ok',
        frozen: false,
        state: migrated,
      };
    }
    throw new Error('存档结构校验未通过或版本不支持');
  } catch (err) {
    const backupKey = `${key}.corrupt.${now}`;
    let savedBackupKey: string | null = backupKey;
    try {
      adapter.setItem(backupKey, rawText);
    } catch {
      savedBackupKey = null;
    }
    return {
      status: 'corrupt',
      frozen: true,
      backupKey: savedBackupKey,
      error: err instanceof Error ? err.message : '存档解析失败',
      state: createFreshState(space, themes, now),
    };
  }
}

export function persistSave(
  adapter: StorageAdapter,
  state: SaveState,
  options: { frozen: boolean },
): PersistResult {
  if (options.frozen) {
    return { ok: false, reason: 'frozen' };
  }
  try {
    adapter.setItem(getStorageKey(state.space), JSON.stringify(state));
    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      reason: 'storage_error',
      error: err instanceof Error ? err.message : '存档写入失败',
    };
  }
}
