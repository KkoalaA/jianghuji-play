import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  SOUND_PREF_KEY,
  isSoundEnabled,
  playCoin,
  playFlip,
  playSpread,
  playTap,
  playTear,
  playUnlock,
  setSoundEnabled,
  toggleSound,
} from '../../src/ui/audio.ts';

describe('procedural audio engine preferences & safe fallback', () => {
  const store = new Map<string, string>();

  beforeEach(() => {
    store.clear();
    vi.stubGlobal('window', {
      localStorage: {
        getItem: (k: string) => store.get(k) ?? null,
        setItem: (k: string, v: string) => {
          store.set(k, v);
        },
      },
    });
  });

  it('defaults to enabled and toggles preference cleanly', () => {
    expect(isSoundEnabled()).toBe(true);
    expect(toggleSound()).toBe(false);
    expect(store.get(SOUND_PREF_KEY)).toBe('off');
    expect(isSoundEnabled()).toBe(false);
    setSoundEnabled(true);
    expect(isSoundEnabled()).toBe(true);
  });

  it('no-ops safely when AudioContext is unavailable', () => {
    expect(() => playTap()).not.toThrow();
    expect(() => playTear()).not.toThrow();
    expect(() => playFlip('paper', true)).not.toThrow();
    expect(() => playFlip('silver', false)).not.toThrow();
    expect(() => playFlip('gold', true)).not.toThrow();
    expect(() => playCoin(3)).not.toThrow();
    expect(() => playSpread(5)).not.toThrow();
    expect(() => playUnlock()).not.toThrow();
  });
});
