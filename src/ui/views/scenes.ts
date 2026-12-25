import type { ThemeManifest } from '../../content/types.ts';
import {
  countUnlockedScenes,
  hasCharacter,
  isSceneUnlocked,
} from '../../core/collection.ts';
import type { SaveState } from '../../core/types.ts';
import { assetUrl } from '../assets.ts';
import { esc, fanSvg, iconSvg } from '../icons.ts';
import { renderThemeTabs } from './album.ts';

export function renderScenesView(
  themes: readonly ThemeManifest[],
  theme: ThemeManifest,
  state: SaveState,
  sceneIndex: number,
): string {
  const scenes = theme.scenes.slice().sort((a, b) => a.order - b.order);
  if (scenes.length === 0) {
    return `<section class="landscapes">
      ${renderThemeTabs(themes, theme.id)}
      <h2 class="orn">江湖画卷</h2>
      <p>当前书卷暂无收录画卷。</p>
    </section>`;
  }

  const safeIndex = Math.max(0, Math.min(sceneIndex, scenes.length - 1));
  const scene = scenes[safeIndex];
  const unlocked = isSceneUnlocked(state, scene);
  const unlockedCount = countUnlockedScenes(state, [theme]);
  const metInScene = scene.members.filter((id) => hasCharacter(state, id)).length;

  const art = unlocked
    ? `<button type="button" class="painting" data-act="zoom:${safeIndex}" aria-label="放大${esc(scene.title)}"><img alt="${esc(scene.title)}" src="${esc(assetUrl(scene.image))}" draggable="false"></button>`
    : `<div class="unseen">${fanSvg()}</div>`;

  const pager =
    scenes.length > 1
      ? `<div class="spread-pager">
          <button type="button" data-act="scene:-1" aria-label="上一幅">${iconSvg('left')}</button>
          <span role="status">第 ${safeIndex + 1} / ${scenes.length} 幅</span>
          <button type="button" data-act="scene:1" aria-label="下一幅">${iconSvg('right')}</button>
        </div>`
      : '';

  return `<section class="landscapes">
    ${renderThemeTabs(themes, theme.id)}
    <h2 class="orn">江湖画卷</h2>
    <p>已展卷 ${unlockedCount} / ${scenes.length}</p>
    <div class="row">
      <div class="paper">${art}</div>
      <h3>${unlocked ? esc(scene.title) : '待展卷'}</h3>
      <p>${unlocked ? esc(scene.description) : `卷中人 ${metInScene} / ${scene.members.length}`}</p>
    </div>
    ${pager}
  </section>`;
}
