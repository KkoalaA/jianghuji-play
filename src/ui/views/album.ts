import { FINISHES, FINISH_LABELS } from '../../content/types.ts';
import type { ThemeManifest } from '../../content/types.ts';
import {
  countMetCharacters,
  getDisplayCard,
  getOwnedForCharacter,
} from '../../core/collection.ts';
import type { SaveState } from '../../core/types.ts';
import { renderCardBack, renderFinishSwatch, renderMiniCard } from '../card/mini.ts';
import { esc, iconSvg } from '../icons.ts';

export function renderThemeTabs(
  themes: readonly ThemeManifest[],
  activeThemeId: string,
): string {
  if (themes.length <= 1) return '';
  return `<div class="theme-tabs" role="group" aria-label="选择书卷">${themes
    .map(
      (t) =>
        `<button type="button" data-act="theme:${esc(t.id)}" aria-pressed="${String(t.id === activeThemeId)}">${esc(t.name)}</button>`,
    )
    .join('')}</div>`;
}

export function renderAlbumView(
  themes: readonly ThemeManifest[],
  theme: ThemeManifest,
  state: SaveState,
  pageIndex: number,
): string {
  const ordered = theme.characters.slice().sort((a, b) => a.order - b.order);
  const total = ordered.length;
  const safeIndex = Math.max(0, Math.min(pageIndex, Math.max(0, total - 1)));
  const character = ordered[safeIndex];
  const metCount = countMetCharacters(state, theme);

  if (!character) {
    return `<section class="album-view"><p>此卷暂无收录人物。</p></section>`;
  }

  const owned = getOwnedForCharacter(state, character.id);
  const displayed = getDisplayCard(state, character.id);
  const art = displayed
    ? character.arts.find((a) => a.id === displayed.artId) ?? character.arts[0]
    : undefined;

  let cardMarkup: string;
  if (displayed && art) {
    const ownedArtIds = new Set(owned.map((c) => c.artId));
    const ownedArts = character.arts.filter((a) => ownedArtIds.has(a.id));
    const finishesForDisplayedArt = FINISHES.filter((f) =>
      owned.some((card) => card.artId === displayed.artId && card.finish === f),
    );

    const artSwitcherHtml =
      ownedArts.length >= 2
        ? `<div class="album-arts" role="group" aria-label="切换展示立绘">${ownedArts
            .map(
              (a) =>
                `<button type="button" class="art-chip${a.id === displayed.artId ? ' active' : ''}" data-act="album-art:${esc(character.id)}:${esc(a.id)}" aria-pressed="${String(a.id === displayed.artId)}">${esc(a.label)}</button>`,
            )
            .join('')}</div>`
        : '';

    const editionsHtml = finishesForDisplayedArt
      .map((f) => {
        const isFeatured = f === displayed.finish;
        return `<button type="button" class="swatch-btn" data-act="album-pin:${esc(character.id)}:${esc(displayed.artId)}:${f}" aria-pressed="${String(isFeatured)}" aria-label="设为展示：${FINISH_LABELS[f]}">${renderFinishSwatch(f, isFeatured)}</button>`;
      })
      .join('');

    cardMarkup = `<div class="album-card-wrap">
      <button type="button" class="album-card-btn" data-act="read:${esc(theme.id)}:${esc(character.id)}:${esc(displayed.artId)}:${displayed.finish}" aria-label="${esc(character.name)}，点击赏鉴">
        ${renderMiniCard(art, displayed.finish, character.name)}
        <span class="album-name">${esc(character.name)}<small>${esc(character.title)}</small></span>
      </button>
      <div class="album-switcher">
        ${artSwitcherHtml}
        <div class="editions" role="group" aria-label="选择卡册展示工艺">${editionsHtml}</div>
      </div>
    </div>`;
  } else {
    cardMarkup = `<div class="album-card-empty">
      ${renderCardBack()}
      <span class="album-name">待相逢</span>
    </div>`;
  }

  return `<section class="album-view">
    ${renderThemeTabs(themes, theme.id)}
    <div class="album-head">
      <h2 class="orn">${esc(theme.name)}</h2>
      <p>已相逢 ${metCount} / ${total}</p>
    </div>
    <div class="album-stage">${cardMarkup}</div>
    <div class="album-controls">
      <button type="button" data-act="album-page:-1" aria-label="上一页"${total <= 1 ? ' disabled' : ''}>${iconSvg('left')}</button>
      <button type="button" data-act="album-dir" class="dir-btn" aria-label="打开目录，当前第 ${safeIndex + 1} / ${total} 页">
        ${iconSvg('grid')}<span>目录</span><small>${safeIndex + 1} / ${total}</small>
      </button>
      <button type="button" data-act="album-page:1" aria-label="下一页"${total <= 1 ? ' disabled' : ''}>${iconSvg('right')}</button>
    </div>
  </section>`;
}

export function renderAlbumDirectory(
  theme: ThemeManifest,
  state: SaveState,
  currentPage: number,
): string {
  const ordered = theme.characters.slice().sort((a, b) => a.order - b.order);
  const cols = ordered.length <= 1 ? 1 : ordered.length === 2 ? 2 : 3;

  return `<div class="dir-grid" data-cols="${cols}">${ordered
    .map((ch, idx) => {
      const displayed = getDisplayCard(state, ch.id);
      const art = displayed
        ? ch.arts.find((a) => a.id === displayed.artId) ?? ch.arts[0]
        : undefined;
      const isCurrent = idx === currentPage;
      if (displayed && art) {
        return `<button type="button" class="dir-item${isCurrent ? ' current' : ''}" data-act="album-jump:${idx}">
          ${renderMiniCard(art, displayed.finish, ch.name)}
          <span>${esc(ch.name)}</span>
        </button>`;
      }
      return `<button type="button" class="dir-item locked${isCurrent ? ' current' : ''}" data-act="album-jump:${idx}">
        ${renderCardBack()}
        <span>待相逢</span>
      </button>`;
    })
    .join('')}</div>`;
}
