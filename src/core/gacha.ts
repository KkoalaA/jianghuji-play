import type { Finish, PackDef, ThemeManifest } from '../content/types.ts';
import type { PendingItem, Rng } from './types.ts';

function pick<T>(items: readonly T[], rng: Rng): T {
  const idx = Math.min(items.length - 1, Math.max(0, Math.floor(rng() * items.length)));
  return items[idx];
}

function take<T>(items: T[], rng: Rng): T {
  const idx = Math.min(items.length - 1, Math.max(0, Math.floor(rng() * items.length)));
  return items.splice(idx, 1)[0];
}

export function rollFinish(rng: Rng): Finish {
  const r = rng();
  if (r < 0.01) return 'gold';
  if (r < 0.1) return 'silver';
  return 'paper';
}

export function drawPackItems(
  theme: ThemeManifest,
  pack: PackDef,
  knownCharacterIds: Set<string>,
  rng: Rng,
): PendingItem[] {
  if (pack.cardsPerPack < 1 || pack.cardsPerPack > theme.characters.length) {
    throw new Error('卡包张数超出当前主题人物总数');
  }

  const charById = new Map(theme.characters.map((ch) => [ch.id, ch]));
  let selectedIds: string[] = [];
  let remainingPool = theme.characters.map((ch) => ch.id);

  if (pack.kind === 'unseen') {
    const unseen = remainingPool.filter((id) => !knownCharacterIds.has(id));
    if (unseen.length === 0) {
      throw new Error('该卷人物都已入册');
    }
    selectedIds.push(pick(unseen, rng));
  }

  if (pack.kind === 'bond' && theme.relations.length > 0) {
    const rel = pick(theme.relations, rng);
    selectedIds = [...rel.members];
    if (pack.cardsPerPack >= 3) {
      const neighbors = theme.relations
        .filter((r) => {
          const [a, b] = r.members;
          return selectedIds.includes(a) !== selectedIds.includes(b);
        })
        .map((r) => (selectedIds.includes(r.members[0]) ? r.members[1] : r.members[0]));
      const uniqueNeighbors = [...new Set(neighbors)];
      if (uniqueNeighbors.length > 0) {
        selectedIds.push(pick(uniqueNeighbors, rng));
      }
    }
  }

  // Deduplicate in case a theme has unusual relations, and cap at cardsPerPack.
  selectedIds = [...new Set(selectedIds)].slice(0, pack.cardsPerPack);
  remainingPool = remainingPool.filter((id) => !selectedIds.includes(id));

  while (selectedIds.length < pack.cardsPerPack) {
    selectedIds.push(take(remainingPool, rng));
  }

  const items: PendingItem[] = [];
  while (selectedIds.length > 0) {
    const characterId = take(selectedIds, rng);
    const character = charById.get(characterId)!;
    const art = character.arts.length === 1 ? character.arts[0] : pick(character.arts, rng);
    const finish = rollFinish(rng);
    knownCharacterIds.add(characterId);
    items.push({
      themeId: theme.id,
      characterId,
      artId: art.id,
      finish,
      revealed: false,
    });
  }

  if (pack.kind === 'guaranteed_foil' && !items.some((item) => item.finish !== 'paper')) {
    const upgradeTarget = pick(items, rng);
    upgradeTarget.finish = rng() < 0.1 ? 'gold' : 'silver';
  }

  return items;
}
