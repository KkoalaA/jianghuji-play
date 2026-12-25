import { describe, expect, it } from 'vitest';
import { getThemesBySpace } from '../../src/content/index.ts';
import type { ThemeManifest } from '../../src/content/types.ts';
import {
  countMetCharacters,
  countUnlockedRelations,
  countUnlockedScenes,
  getDisplayCard,
  setDisplayPreference,
} from '../../src/core/collection.ts';
import { createFreshState, orderPacks, revealAllRemaining } from '../../src/core/unpack.ts';

describe('collection & theme extensibility (Test Case 3 data layer)', () => {
  const demoThemes = getThemesBySpace('demo');
  const chuncha = demoThemes[0];

  const miniTwoCardTheme: ThemeManifest = {
    id: 'theme_sample_two',
    name: '二卡样例',
    space: 'demo',
    order: 2,
    characters: [
      {
        id: 'char_alpha',
        order: 1,
        name: '角色甲',
        title: '样例一',
        defaultArtId: 'art_a1',
        arts: [
          {
            id: 'art_a1',
            label: '常服',
            image: 'assets/demo-chuncha/lu.webp',
            alt: '样例甲',
            portraitFocus: [50, 15],
          },
        ],
        chapters: [{ heading: '小传', paragraphs: ['测试段落。'] }],
        dupLines: ['重逢一句。'],
      },
      {
        id: 'char_beta',
        order: 2,
        name: '角色乙',
        title: '样例二',
        defaultArtId: 'art_b1',
        arts: [
          {
            id: 'art_b1',
            label: '常服',
            image: 'assets/demo-chuncha/gu.webp',
            alt: '样例乙',
            portraitFocus: [50, 15],
          },
        ],
        chapters: [{ heading: '小传', paragraphs: ['测试段落。'] }],
        dupLines: ['重逢一句。'],
      },
    ],
    relations: [
      {
        id: 'rel_alpha_beta',
        order: 1,
        members: ['char_alpha', 'char_beta'],
        label: '同行',
        summary: '样例关系。',
        encounterTitle: '初会',
        lines: ['甲语。', '乙语。'],
      },
    ],
    scenes: [
      {
        id: 'scene_ab',
        order: 1,
        title: '样例画卷',
        description: '样例描述。',
        image: 'assets/demo-chuncha/tea.webp',
        members: ['char_alpha', 'char_beta'],
      },
    ],
    packs: [
      {
        id: 'pack_two',
        order: 1,
        name: '双人包',
        description: '必得二人',
        cover: 'assets/demo-chuncha/river.webp',
        price: 100,
        cardsPerPack: 2,
        allowedCounts: [1],
        kind: 'bond',
      },
    ],
  };

  it('keeps old collection and display preferences stable when reordering, adding art, and adding a 2-card theme', () => {
    const t0 = 1_700_000_000_000;
    let state = createFreshState('demo', demoThemes, t0);
    state = {
      ...state,
      book: [
        {
          themeId: chuncha.id,
          characterId: 'char_tang',
          artId: 'art_default',
          finish: 'paper',
          obtainedAt: t0,
        },
        {
          themeId: chuncha.id,
          characterId: 'char_tang',
          artId: 'art_default',
          finish: 'gold',
          obtainedAt: t0 + 1,
        },
        {
          themeId: chuncha.id,
          characterId: 'char_tang',
          artId: 'art_winter',
          finish: 'silver',
          obtainedAt: t0 + 2,
        },
      ],
    };

    // Pin gold default art first, then ensure each artId keeps its own independent finishes.
    state = setDisplayPreference(state, 'char_tang', 'art_default', 'gold');
    expect(getDisplayCard(state, 'char_tang')?.finish).toBe('gold');
    expect(getDisplayCard(state, 'char_tang')?.artId).toBe('art_default');

    // Switch pinned display to winter art (silver finish).
    const switched = setDisplayPreference(state, 'char_tang', 'art_winter', 'silver');
    expect(getDisplayCard(switched, 'char_tang')?.artId).toBe('art_winter');
    expect(getDisplayCard(switched, 'char_tang')?.finish).toBe('silver');

    // Cannot pin an unowned combination even if the character and artId exist.
    expect(() =>
      setDisplayPreference(switched, 'char_tang', 'art_winter', 'gold'),
    ).toThrow('尚未收藏该版本与工艺的卡片');

    // Reorder existing theme characters & add the 2-card theme.
    const reorderedChuncha: ThemeManifest = {
      ...chuncha,
      characters: [...chuncha.characters].reverse(),
    };
    const extendedThemes = [reorderedChuncha, miniTwoCardTheme];

    expect(countMetCharacters(state, reorderedChuncha)).toBe(1);
    expect(countMetCharacters(state, miniTwoCardTheme)).toBe(0);
    expect(getDisplayCard(state, 'char_tang')).toEqual({
      themeId: chuncha.id,
      characterId: 'char_tang',
      artId: 'art_default',
      finish: 'gold',
      obtainedAt: t0 + 1,
    });

    // Draw from the 2-card theme and unlock its relation and scene without affecting old theme.
    let drawn = orderPacks(state, extendedThemes, miniTwoCardTheme.id, 'pack_two', 1, t0 + 1000, () => 0.3);
    drawn = revealAllRemaining(drawn, miniTwoCardTheme, t0 + 2000, () => 0.3);
    expect(countMetCharacters(drawn, miniTwoCardTheme)).toBe(2);
    expect(countMetCharacters(drawn, reorderedChuncha)).toBe(1);
    expect(countUnlockedRelations(drawn, extendedThemes)).toBe(1);
    expect(countUnlockedScenes(drawn, extendedThemes)).toBe(1);
    expect(getDisplayCard(drawn, 'char_tang')?.finish).toBe('gold');
  });
});
