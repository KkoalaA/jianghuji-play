import { describe, expect, it } from 'vitest';
import { getThemesBySpace } from '../../src/content/index.ts';
import type { Rng } from '../../src/core/types.ts';
import {
  completePendingSummary,
  createFreshState,
  orderPacks,
  revealAllRemaining,
  revealNextCard,
  ripPendingPack,
} from '../../src/core/unpack.ts';
import { loadSave, persistSave } from '../../src/storage/save.ts';
import type { StorageAdapter } from '../../src/storage/save.ts';

function createMemoryStorage(): StorageAdapter {
  const map = new Map<string, string>();
  return {
    getItem: (key) => map.get(key) ?? null,
    setItem: (key, value) => {
      map.set(key, value);
    },
    removeItem: (key) => {
      map.delete(key);
    },
  };
}

function makeSeededRng(seed: number): Rng {
  let state = seed >>> 0;
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 0x100000000;
  };
}

describe('unpack flow (including Test Case 1)', () => {
  const demoThemes = getThemesBySpace('demo');
  const chuncha = demoThemes[0];

  it('recovers mid-way through 3 packs without double-charge, re-draw, double-refund, or lost progress', () => {
    const storage = createMemoryStorage();
    const rng = makeSeededRng(42);
    const t0 = 1_700_000_000_000;

    let state = createFreshState('demo', demoThemes, t0);
    // Buy 3 standard packs (3 * 100 = 300 cash, 15 cards).
    state = orderPacks(state, demoThemes, chuncha.id, 'pack_river', 3, t0, rng);
    const balanceAfterBuy = state.cash;
    expect(balanceAfterBuy).toBe(900);
    expect(state.pending?.items).toHaveLength(15);
    expect(persistSave(storage, state, { frozen: false }).ok).toBe(true);

    // Capture locked deck snapshot right after purchase.
    const lockedSequence = state.pending!.items.map((item) => ({
      characterId: item.characterId,
      artId: item.artId,
      finish: item.finish,
    }));

    // Rip and reveal first 7 cards, persisting after each card.
    state = ripPendingPack(state);
    expect(persistSave(storage, state, { frozen: false }).ok).toBe(true);

    let refundSoFar = 0;
    for (let i = 0; i < 7; i += 1) {
      state = revealNextCard(state, chuncha, t0 + i * 1000, rng);
      const revealed = state.pending!.items[i];
      if (revealed.isDup) refundSoFar += revealed.refund ?? 0;
      expect(persistSave(storage, state, { frozen: false }).ok).toBe(true);
    }

    const cashBeforeClose = state.cash;
    expect(cashBeforeClose).toBe(balanceAfterBuy + refundSoFar);
    const bookCountBeforeClose = state.book.length;
    const seventhCardBeforeClose = state.pending!.items[6];

    // Simulate closing and reopening the app.
    const reloaded = loadSave(storage, 'demo', demoThemes, t0 + 10_000);
    expect(reloaded.status).toBe('ok');
    expect(reloaded.frozen).toBe(false);

    let restored = reloaded.state;
    // No double-charge & no double-refund.
    expect(restored.cash).toBe(cashBeforeClose);
    expect(restored.pending?.pos).toBe(7);
    expect(restored.pending?.ripped).toBe(true);
    expect(restored.pending?.finished).toBe(false);
    expect(restored.book).toHaveLength(bookCountBeforeClose);
    expect(restored.pending?.items[6]).toEqual(seventhCardBeforeClose);

    // Remaining cards are strictly unchanged.
    expect(
      restored.pending!.items.map((item) => ({
        characterId: item.characterId,
        artId: item.artId,
        finish: item.finish,
      })),
    ).toEqual(lockedSequence);

    // Continue revealing remaining 8 cards one by one.
    while (restored.pending && restored.pending.pos < restored.pending.items.length) {
      restored = revealNextCard(restored, chuncha, t0 + 20_000, rng);
    }

    // Card 15 / 15 must remain individually visible (finished === false) before summary.
    expect(restored.pending?.pos).toBe(15);
    expect(restored.pending?.finished).toBe(false);
    expect(restored.openedPacks).toBe(3);

    const totalRefund = restored.pending!.items.reduce(
      (sum, item) => sum + (item.refund ?? 0),
      0,
    );
    expect(restored.cash).toBe(balanceAfterBuy + totalRefund);

    // One more revealNextCard ("摊开看看") transitions to finished summary without double-settling.
    const summarized = revealNextCard(restored, chuncha, t0 + 25_000, rng);
    expect(summarized.pending?.finished).toBe(true);
    expect(summarized.openedPacks).toBe(3);
    expect(summarized.cash).toBe(restored.cash);
    expect(summarized.book).toHaveLength(restored.book.length);

    // Calling revealNextCard again after finished is a complete no-op.
    const afterExtraReveal = revealNextCard(summarized, chuncha, t0 + 30_000, rng);
    expect(afterExtraReveal).toBe(summarized);
    expect(afterExtraReveal.cash).toBe(summarized.cash);
    expect(afterExtraReveal.book).toHaveLength(summarized.book.length);

    // Completing summary clears pending.
    const completed = completePendingSummary(afterExtraReveal);
    expect(completed.pending).toBeNull();
  });

  it('prevents double-settling if an already-revealed item is encountered', () => {
    const t0 = 1_700_000_000_000;
    let state = createFreshState('demo', demoThemes, t0);
    state = orderPacks(state, demoThemes, chuncha.id, 'pack_river', 1, t0, () => 0.5);
    state = ripPendingPack(state);
    // Simulate a corrupted mid-state where pos lagged behind an already revealed item.
    const tampered = {
      ...state,
      pending: {
        ...state.pending!,
        items: state.pending!.items.map((item, idx) =>
          idx === 0 ? { ...item, revealed: true, isDup: true, refund: 2 } : item,
        ),
      },
    };
    const next = revealNextCard(tampered, chuncha, t0 + 1000, () => 0.5);
    expect(next.pending?.pos).toBe(1);
    expect(next.cash).toBe(tampered.cash);
    expect(next.book).toHaveLength(0);
  });

  it('enforces guaranteed foil pack and unseen pack rules', () => {
    const t0 = 1_700_000_000_000;
    const alwaysZeroPointFive = () => 0.5;
    let state = createFreshState('demo', demoThemes, t0);

    // guaranteed_foil must upgrade at least one paper card even when RNG always rolls paper.
    state = orderPacks(state, demoThemes, chuncha.id, 'pack_jade', 1, t0, alwaysZeroPointFive);
    expect(state.pending!.items.some((item) => item.finish !== 'paper')).toBe(true);
    state = revealAllRemaining(state, chuncha, t0 + 1000, alwaysZeroPointFive);
    state = completePendingSummary(state);

    // Collect all 6 characters so unseen pack throws without charging cash.
    const fullBook = chuncha.characters.map((ch) => ({
      themeId: chuncha.id,
      characterId: ch.id,
      artId: ch.defaultArtId,
      finish: 'paper' as const,
      obtainedAt: t0,
    }));
    const fullState = { ...state, book: fullBook, cash: 2000 };
    expect(() =>
      orderPacks(fullState, demoThemes, chuncha.id, 'pack_rare', 1, t0 + 2000, alwaysZeroPointFive),
    ).toThrow('该卷人物都已入册');
    expect(fullState.cash).toBe(2000);
  });
});
