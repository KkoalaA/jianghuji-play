import type { Finish, ThemeManifest } from '../content/types.ts';
import {
  countMetCharacters,
  countUnlockedRelations,
  countUnlockedScenes,
} from './collection.ts';
import type { SaveState } from './types.ts';

export const INITIAL_CASH = 1200;
export const BASE_HOURLY = 20;
export const PER_CHARACTER_HOURLY = 0.2;
export const FINISH_HOURLY_BONUS: Record<Finish, number> = {
  paper: 0,
  silver: 0.1,
  gold: 0.3,
};
export const PER_RELATION_HOURLY = 0.1;
export const PER_SCENE_HOURLY = 1;
export const MAX_OFFLINE_MS = 7 * 86_400_000;
export const DUP_REFUND: Record<Finish, number> = {
  paper: 2,
  silver: 5,
  gold: 15,
};

export function calcHourlyRate(
  state: SaveState,
  themes: readonly ThemeManifest[],
): number {
  const met = countMetCharacters(state);
  const finishBonus = state.book.reduce(
    (sum, card) => sum + FINISH_HOURLY_BONUS[card.finish],
    0,
  );
  const rels = countUnlockedRelations(state, themes);
  const scenes = countUnlockedScenes(state, themes);
  return (
    Math.round(
      (BASE_HOURLY +
        met * PER_CHARACTER_HOURLY +
        finishBonus +
        rels * PER_RELATION_HOURLY +
        scenes * PER_SCENE_HOURLY) *
        10,
    ) / 10
  );
}

export function collectOfflineIncome(
  state: SaveState,
  themes: readonly ThemeManifest[],
  now: number,
): SaveState {
  const gap = Math.max(0, Math.min(now - state.lastCollectedAt, MAX_OFFLINE_MS));
  const earned = (calcHourlyRate(state, themes) * gap) / 3_600_000;
  return {
    ...state,
    cash: state.cash + earned,
    lastCollectedAt: Math.max(state.lastCollectedAt, now),
  };
}
