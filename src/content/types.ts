export const FINISHES = ['paper', 'silver', 'gold'] as const;

export type Finish = (typeof FINISHES)[number];

export const FINISH_LABELS: Record<Finish, string> = {
  paper: '普卡',
  silver: '闪卡',
  gold: '金卡',
};

export type SaveSpace = 'demo' | 'main';

export interface ArtVariant {
  id: string;
  label: string;
  image: string;
  alt: string;
  portraitFocus: [number, number];
}

export interface Chapter {
  heading: string;
  paragraphs: string[];
}

export interface CharacterDef {
  id: string;
  order: number;
  name: string;
  title: string;
  defaultArtId: string;
  arts: ArtVariant[];
  chapters: Chapter[];
  dupLines: string[];
}

export interface RelationDef {
  id: string;
  order: number;
  members: [string, string];
  label: string;
  summary: string;
  encounterTitle: string;
  lines: [string, string];
}

export interface SceneDef {
  id: string;
  order: number;
  title: string;
  description: string;
  image: string;
  members: string[];
}

export type PackKind = 'standard' | 'bond' | 'unseen' | 'guaranteed_foil';

export interface PackDef {
  id: string;
  order: number;
  name: string;
  description: string;
  cover: string;
  price: number;
  cardsPerPack: number;
  allowedCounts: number[];
  kind: PackKind;
}

export interface ThemeManifest {
  id: string;
  name: string;
  space: SaveSpace;
  order: number;
  characters: CharacterDef[];
  relations: RelationDef[];
  scenes: SceneDef[];
  packs: PackDef[];
}
