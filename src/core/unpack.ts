import type { SaveSpace, ThemeManifest } from '../content/types.ts';
import {
  countUnlockedRelations,
  countUnlockedScenes,
  hasCharacter,
  hasExactCard,
} from './collection.ts';
import { collectOfflineIncome, DUP_REFUND, INITIAL_CASH } from './economy.ts';
import { drawPackItems } from './gacha.ts';
import type { Rng, SaveState } from './types.ts';

let txSeq = 0;

function makeTxId(now: number): string {
  txSeq += 1;
  return `tx_${now}_${txSeq}`;
}

export function createFreshState(
  space: SaveSpace,
  themes: readonly ThemeManifest[],
  now: number,
): SaveState {
  const firstTheme = themes[0];
  const chosenThemeId = firstTheme?.id ?? '';
  const chosenPackByTheme: Record<string, string> = {};
  for (const theme of themes) {
    if (theme.packs[0]) {
      chosenPackByTheme[theme.id] = theme.packs[0].id;
    }
  }
  return {
    schemaVersion: 1,
    space,
    cash: INITIAL_CASH,
    lastCollectedAt: now,
    book: [],
    display: {},
    pending: null,
    openedPacks: 0,
    chosenThemeId,
    chosenPackByTheme,
  };
}

export function orderPacks(
  state: SaveState,
  themes: readonly ThemeManifest[],
  themeId: string,
  packId: string,
  count: number,
  now: number,
  rng: Rng,
): SaveState {
  const settled = collectOfflineIncome(state, themes, now);
  if (settled.pending) {
    throw new Error('请先拆完手上的卡包');
  }
  const theme = themes.find((t) => t.id === themeId);
  if (!theme) {
    throw new Error('未找到对应书卷');
  }
  const pack = theme.packs.find((p) => p.id === packId);
  if (!pack || !pack.allowedCounts.includes(count)) {
    throw new Error('请选择有效数量');
  }
  const price = pack.price * count;
  if (settled.cash < price) {
    throw new Error('银两不足');
  }

  const known = new Set(settled.book.map((card) => card.characterId));
  const items = Array.from({ length: count }, () =>
    drawPackItems(theme, pack, known, rng),
  ).flat();

  return {
    ...settled,
    cash: settled.cash - price,
    chosenThemeId: themeId,
    chosenPackByTheme: {
      ...settled.chosenPackByTheme,
      [themeId]: packId,
    },
    pending: {
      txId: makeTxId(now),
      themeId,
      packId,
      count,
      cardsPerPack: pack.cardsPerPack,
      items,
      ripped: false,
      pos: 0,
      finished: false,
      relationsBefore: countUnlockedRelations(settled, themes),
      scenesBefore: countUnlockedScenes(settled, themes),
      createdAt: now,
    },
  };
}

export function ripPendingPack(state: SaveState): SaveState {
  if (!state.pending || state.pending.ripped) {
    return state;
  }
  return {
    ...state,
    pending: {
      ...state.pending,
      ripped: true,
    },
  };
}

export function revealNextCard(
  state: SaveState,
  theme: ThemeManifest,
  now: number,
  rng: Rng,
): SaveState {
  const p = state.pending;
  if (!p || !p.ripped || p.finished) {
    return state;
  }
  if (p.pos >= p.items.length) {
    return {
      ...state,
      pending: { ...p, finished: true },
    };
  }

  const current = p.items[p.pos];
  const nextPos = p.pos + 1;
  const reachedEnd = nextPos === p.items.length;

  // Idempotency guard: if an item is already marked revealed, advance pointer without double-settling.
  if (current.revealed) {
    return {
      ...state,
      pending: {
        ...p,
        pos: nextPos,
        finished: reachedEnd,
      },
      openedPacks: reachedEnd ? state.openedPacks + p.count : state.openedPacks,
    };
  }

  const isDup = hasExactCard(state, current.characterId, current.artId, current.finish);
  const isFirstCharacter = !hasCharacter(state, current.characterId);
  const character = theme.characters.find((ch) => ch.id === current.characterId);
  const linePoolSize = character?.dupLines.length ?? 1;

  const updatedItem = isDup
    ? {
        ...current,
        revealed: true,
        isDup: true,
        isFirstCharacter: false,
        refund: DUP_REFUND[current.finish],
        dupLineIndex: Math.min(linePoolSize - 1, Math.max(0, Math.floor(rng() * linePoolSize))),
      }
    : {
        ...current,
        revealed: true,
        isDup: false,
        isFirstCharacter,
      };

  const nextItems = p.items.slice();
  nextItems[p.pos] = updatedItem;

  const nextBook = isDup
    ? state.book
    : [
        ...state.book,
        {
          themeId: current.themeId,
          characterId: current.characterId,
          artId: current.artId,
          finish: current.finish,
          obtainedAt: now,
        },
      ];

  const nextCash = isDup ? state.cash + DUP_REFUND[current.finish] : state.cash;

  return {
    ...state,
    cash: nextCash,
    book: nextBook,
    openedPacks: reachedEnd ? state.openedPacks + p.count : state.openedPacks,
    pending: {
      ...p,
      items: nextItems,
      pos: nextPos,
      // Keep finished false on the final card so it stays visible before entering summary.
      finished: false,
    },
  };
}

export function revealAllRemaining(
  state: SaveState,
  theme: ThemeManifest,
  now: number,
  rng: Rng,
): SaveState {
  if (!state.pending || state.pending.finished) {
    return state;
  }
  let next = state.pending.ripped ? state : ripPendingPack(state);
  while (next.pending && next.pending.pos < next.pending.items.length) {
    const beforePos = next.pending.pos;
    next = revealNextCard(next, theme, now, rng);
    if (next.pending && next.pending.pos === beforePos) {
      break;
    }
  }
  if (next.pending && !next.pending.finished) {
    next = revealNextCard(next, theme, now, rng);
  }
  return next;
}

export function completePendingSummary(state: SaveState): SaveState {
  if (!state.pending || !state.pending.finished) {
    return state;
  }
  return {
    ...state,
    pending: null,
  };
}
