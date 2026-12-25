import { describe, expect, it } from 'vitest';
import { getThemesBySpace } from '../../src/content/index.ts';
import type { CharacterDef, RelationDef } from '../../src/content/types.ts';
import { computeOrbitOrder } from '../../src/ui/views/links.ts';

describe('dynamic relation orbit ordering', () => {
  it('orders the 6-character demo theme along connected relations without duplicates', () => {
    const chuncha = getThemesBySpace('demo')[0];
    const ordered = computeOrbitOrder(chuncha.characters, chuncha.relations);
    expect(ordered).toHaveLength(6);
    expect(new Set(ordered.map((c) => c.id)).size).toBe(6);

    const edgeSet = new Set(
      chuncha.relations.flatMap((r) => [
        `${r.members[0]}::${r.members[1]}`,
        `${r.members[1]}::${r.members[0]}`,
      ]),
    );
    // Every consecutive pair in the ring should be directly linked in this cyclic graph.
    for (let i = 0; i < ordered.length; i += 1) {
      const a = ordered[i].id;
      const b = ordered[(i + 1) % ordered.length].id;
      expect(edgeSet.has(`${a}::${b}`)).toBe(true);
    }
  });

  it('handles a 2-character theme cleanly without hardcoded assumptions', () => {
    const chars: CharacterDef[] = [
      {
        id: 'char_a',
        order: 1,
        name: '甲',
        title: '一',
        defaultArtId: 'art_1',
        arts: [],
        chapters: [],
        dupLines: [],
      },
      {
        id: 'char_b',
        order: 2,
        name: '乙',
        title: '二',
        defaultArtId: 'art_1',
        arts: [],
        chapters: [],
        dupLines: [],
      },
    ];
    const rels: RelationDef[] = [
      {
        id: 'rel_ab',
        order: 1,
        members: ['char_a', 'char_b'],
        label: '同行',
        summary: '',
        encounterTitle: '初会',
        lines: ['甲', '乙'],
      },
    ];
    const ordered = computeOrbitOrder(chars, rels);
    expect(ordered.map((c) => c.id)).toEqual(['char_a', 'char_b']);
  });
});
