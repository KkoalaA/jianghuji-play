import { describe, expect, it } from 'vitest';
import { getThemesBySpace } from '../../src/content/index.ts';
import { calcHourlyRate, collectOfflineIncome, MAX_OFFLINE_MS } from '../../src/core/economy.ts';
import { createFreshState } from '../../src/core/unpack.ts';

describe('economy & offline income', () => {
  const demoThemes = getThemesBySpace('demo');
  const chuncha = demoThemes[0];

  it('matches prototype hourly formula precisely', () => {
    const t0 = 1_700_000_000_000;
    const state = {
      ...createFreshState('demo', demoThemes, t0),
      book: [
        // 3 characters unlock rel_tang_lu, rel_tang_qian, and scene_tea.
        { themeId: chuncha.id, characterId: 'char_tang', artId: 'art_default', finish: 'paper' as const, obtainedAt: t0 },
        { themeId: chuncha.id, characterId: 'char_lu', artId: 'art_default', finish: 'silver' as const, obtainedAt: t0 },
        { themeId: chuncha.id, characterId: 'char_qian', artId: 'art_default', finish: 'gold' as const, obtainedAt: t0 },
      ],
    };
    // 20 + 3*0.2 + (0 + 0.1 + 0.3) + 2*0.1 + 1 = 22.2
    expect(calcHourlyRate(state, demoThemes)).toBe(22.2);
  });

  it('accumulates offline income up to 7 days and handles clock rollback safely', () => {
    const t0 = 1_700_000_000_000;
    const base = createFreshState('demo', demoThemes, t0);

    // 3 days at 20/hour = 1440
    const after3Days = collectOfflineIncome(base, demoThemes, t0 + 3 * 86_400_000);
    expect(after3Days.cash).toBe(1200 + 1440);

    // 10 days is strictly capped at 7 days: 7 * 24 * 20 = 3360
    const after10Days = collectOfflineIncome(base, demoThemes, t0 + 10 * 86_400_000);
    expect(after10Days.cash).toBe(1200 + (MAX_OFFLINE_MS / 3_600_000) * 20);

    // Clock rollback never deducts cash or regresses lastCollectedAt.
    const rollback = collectOfflineIncome(after3Days, demoThemes, t0);
    expect(rollback.cash).toBe(after3Days.cash);
    expect(rollback.lastCollectedAt).toBe(after3Days.lastCollectedAt);
  });
});
