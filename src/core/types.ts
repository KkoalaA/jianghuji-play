import type { Finish, SaveSpace } from '../content/types.ts';

export type Rng = () => number;

export interface OwnedCard {
  themeId: string;
  characterId: string;
  artId: string;
  finish: Finish;
  obtainedAt: number;
}

export interface DisplayPref {
  artId: string;
  finish: Finish;
}

export interface PendingItem {
  themeId: string;
  characterId: string;
  artId: string;
  finish: Finish;
  revealed: boolean;
  isDup?: boolean;
  isFirstCharacter?: boolean;
  refund?: number;
  dupLineIndex?: number;
}

export interface PendingUnpack {
  txId: string;
  themeId: string;
  packId: string;
  count: number;
  cardsPerPack: number;
  items: PendingItem[];
  ripped: boolean;
  pos: number;
  finished: boolean;
  relationsBefore: number;
  scenesBefore: number;
  createdAt: number;
}

export interface SaveState {
  schemaVersion: 1;
  space: SaveSpace;
  cash: number;
  lastCollectedAt: number;
  book: OwnedCard[];
  display: Record<string, DisplayPref>;
  pending: PendingUnpack | null;
  openedPacks: number;
  chosenThemeId: string;
  chosenPackByTheme: Record<string, string>;
}
