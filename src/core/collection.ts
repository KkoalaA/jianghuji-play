import type { Finish, RelationDef, SceneDef, ThemeManifest } from '../content/types.ts';
import type { OwnedCard, SaveState } from './types.ts';

export function cardKey(characterId: string, artId: string, finish: Finish): string {
  return `${characterId}::${artId}::${finish}`;
}

export function hasCharacter(state: SaveState, characterId: string): boolean {
  return state.book.some((card) => card.characterId === characterId);
}

export function hasExactCard(
  state: SaveState,
  characterId: string,
  artId: string,
  finish: Finish,
): boolean {
  return state.book.some(
    (card) =>
      card.characterId === characterId && card.artId === artId && card.finish === finish,
  );
}

export function getOwnedForCharacter(state: SaveState, characterId: string): OwnedCard[] {
  return state.book.filter((card) => card.characterId === characterId);
}

export function countMetCharacters(state: SaveState, theme?: ThemeManifest): number {
  if (!theme) {
    return new Set(state.book.map((card) => card.characterId)).size;
  }
  const themeCharIds = new Set(theme.characters.map((ch) => ch.id));
  return new Set(
    state.book.filter((card) => themeCharIds.has(card.characterId)).map((c) => c.characterId),
  ).size;
}

export function getDisplayCard(state: SaveState, characterId: string): OwnedCard | undefined {
  const owned = getOwnedForCharacter(state, characterId);
  if (owned.length === 0) return undefined;
  const pref = state.display[characterId];
  if (pref) {
    const matched = owned.find(
      (card) => card.artId === pref.artId && card.finish === pref.finish,
    );
    if (matched) return matched;
  }
  return owned[0];
}

export function setDisplayPreference(
  state: SaveState,
  characterId: string,
  artId: string,
  finish: Finish,
): SaveState {
  if (!hasExactCard(state, characterId, artId, finish)) {
    throw new Error('尚未收藏该版本与工艺的卡片');
  }
  return {
    ...state,
    display: {
      ...state.display,
      [characterId]: { artId, finish },
    },
  };
}

export function isRelationUnlocked(state: SaveState, relation: RelationDef): boolean {
  return relation.members.every((id) => hasCharacter(state, id));
}

export function countUnlockedRelations(
  state: SaveState,
  themes: readonly ThemeManifest[],
): number {
  let count = 0;
  for (const theme of themes) {
    for (const rel of theme.relations) {
      if (isRelationUnlocked(state, rel)) count += 1;
    }
  }
  return count;
}

export function isSceneUnlocked(state: SaveState, scene: SceneDef): boolean {
  return scene.members.every((id) => hasCharacter(state, id));
}

export function countUnlockedScenes(
  state: SaveState,
  themes: readonly ThemeManifest[],
): number {
  let count = 0;
  for (const theme of themes) {
    for (const scene of theme.scenes) {
      if (isSceneUnlocked(state, scene)) count += 1;
    }
  }
  return count;
}
