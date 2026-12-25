import { FINISH_LABELS } from '../../content/types.ts';
import type { PackDef, ThemeManifest } from '../../content/types.ts';
import {
  countMetCharacters,
  countUnlockedRelations,
  countUnlockedScenes,
} from '../../core/collection.ts';
import type { PendingItem, PendingUnpack, SaveState } from '../../core/types.ts';
import { assetUrl } from '../assets.ts';
import { renderCardBack, renderFinishSwatch, renderMiniCard } from '../card/mini.ts';
import { coinSvg, esc, iconSvg } from '../icons.ts';

export const fmtSilver = (n: number): string => Math.floor(n).toLocaleString('en-US');

function packCover(pack: PackDef, cls = ''): string {
  return `<span class="wrapper${cls ? ` ${cls}` : ''}"><img alt="${esc(pack.name)}" src="${esc(assetUrl(pack.cover))}" draggable="false"><i></i><b></b></span>`;
}

function getChosenPackIndex(theme: ThemeManifest, state: SaveState): number {
  const savedId = state.chosenPackByTheme[theme.id];
  const idx = theme.packs.findIndex((p) => p.id === savedId);
  return idx >= 0 ? idx : 0;
}

function spreadClass(size: number): string {
  if (size <= 1) return 'one';
  if (size === 2) return 'two';
  if (size === 3) return 'three';
  if (size === 4) return 'four';
  return 'five';
}

function renderNewBadge(item: PendingItem, mini = false): string {
  if (item.isDup) return '';
  const cls = `card-new-badge${mini ? ' mini-badge' : ''}${item.isFirstCharacter ? ' first' : ''}`;
  const label = item.isFirstCharacter ? '初遇新卡' : '新收藏';
  return `<span class="${cls}" aria-label="${label}">新</span>`;
}

function itemIndicator(item: PendingItem): string {
  if (item.isDup) {
    return `<span class="loot-coin">+${item.refund ?? 0}两</span>`;
  }
  return '';
}

export function renderPackHome(
  theme: ThemeManifest,
  state: SaveState,
  quantity = 1,
): string {
  const packs = theme.packs;
  if (packs.length === 0) {
    return `<div class="empty-space"><p>当前书卷暂未配置卡包。</p></div>`;
  }
  const idx = getChosenPackIndex(theme, state);
  const pack = packs[idx];
  const full =
    pack.kind === 'unseen' && countMetCharacters(state, theme) === theme.characters.length;
  const safeQty = pack.allowedCounts.includes(quantity)
    ? quantity
    : (pack.allowedCounts[0] ?? 1);
  const totalCost = pack.price * safeQty;
  const hasMultiple = packs.length > 1;
  const prevIdx = (idx - 1 + packs.length) % packs.length;
  const nextIdx = (idx + 1) % packs.length;

  const wings = hasMultiple
    ? `<button type="button" data-act="pick:-1" class="packet west" aria-label="${esc(packs[prevIdx].name)}">${packCover(packs[prevIdx])}</button>` +
      `<button type="button" data-act="pick:1" class="packet east" aria-label="${esc(packs[nextIdx].name)}">${packCover(packs[nextIdx])}</button>`
    : '';
  const arrows = hasMultiple
    ? `<button type="button" data-act="pick:-1" class="arrow prev" aria-label="上一包">${iconSvg('left')}</button>` +
      `<button type="button" data-act="pick:1" class="arrow next" aria-label="下一包">${iconSvg('right')}</button>`
    : '';
  const pips = hasMultiple
    ? `<div class="pips">${packs
        .map(
          (p, i) =>
            `<button type="button" data-act="jump:${i}" class="${i === idx ? 'on' : ''}" aria-label="${esc(p.name)}"><i></i></button>`,
        )
        .join('')}</div>`
    : '';
  const qtyPicker =
    !full && pack.allowedCounts.length > 1
      ? `<div class="pack-qty" role="group" aria-label="选择开包数量">${pack.allowedCounts
          .map(
            (v) =>
              `<button type="button" data-act="qty:${v}" class="${v === safeQty ? 'chosen' : ''}" aria-pressed="${String(v === safeQty)}">${v} 包</button>`,
          )
          .join('')}</div>`
      : '';

  return `<div class="showcase">
    <div class="carousel">
      ${wings}
      <button type="button" data-act="pay" class="packet mainpack" aria-label="${esc(pack.name)}"${full ? ' disabled' : ''}>${packCover(pack)}</button>
      ${arrows}
    </div>
    ${pips}
    <h2 class="orn">${esc(pack.name)}</h2>
    <div class="desc">${pack.cardsPerPack * safeQty} 张　·　${esc(pack.description)}</div>
    ${qtyPicker}
    <button type="button" data-act="pay" class="primary"${full ? ' disabled' : ''}>${
      full
        ? '人物已集齐'
        : `开 ${safeQty} 包 <em></em>${coinSvg()}${fmtSilver(totalCost)} 两`
    }</button>
  </div>`;
}

export function renderUnpackStage(
  theme: ThemeManifest,
  pending: PendingUnpack,
): string {
  const pack = theme.packs.find((p) => p.id === pending.packId) ?? theme.packs[0];
  const len = pending.items.length;
  const current = pending.pos > 0 ? pending.items[pending.pos - 1] : undefined;
  const atLast = pending.pos >= len;

  if (!pending.ripped) {
    return `<div class="showcase unpack">
      <h2 class="orn">${esc(pack.name)}${pending.count > 1 ? ` × ${pending.count}` : ''}</h2>
      <div class="carousel">
        <button type="button" data-act="tear" class="sealed" aria-label="撕开封口">
          ${packCover(pack)}<span class="ripline"></span><span class="seam"></span>
        </button>
      </div>
      <div class="steps">
        <button type="button" data-act="tear" class="primary">撕开封口</button>
        <div class="subaction-spacer"></div>
      </div>
    </div>`;
  }

  const charDef = current
    ? theme.characters.find((c) => c.id === current.characterId)
    : undefined;
  const artDef =
    charDef && current
      ? charDef.arts.find((a) => a.id === current.artId) ?? charDef.arts[0]
      : undefined;

  const deck =
    (len - pending.pos > 1 ? `<span class="shadowcard far">${renderCardBack()}</span>` : '') +
    (len > pending.pos ? `<span class="shadowcard near">${renderCardBack()}</span>` : '');
  const cardFront =
    current && artDef
      ? `<span class="turning-front-wrap">${renderMiniCard(artDef, current.finish, charDef?.name ?? '')}${renderNewBadge(current, false)}</span>`
      : '';

  // Keep greeting clean & evocative: duplicate quotes & refunds only; new cards use corner "新" badge.
  let greeting = '';
  if (current && charDef && current.isDup) {
    const line = charDef.dupLines[current.dupLineIndex ?? 0] ?? '';
    greeting = `<span class="quote">“${esc(line)}”</span><span class="reward">${coinSvg()}+${current.refund ?? 0} 两</span>`;
  }

  const primaryLabel = atLast ? '摊开看看' : pending.pos > 0 ? '下一张' : '翻开';
  const skipBtn = !atLast
    ? `<button type="button" data-act="skip" class="subaction">一起翻开</button>`
    : `<div class="subaction-spacer"></div>`;

  return `<div class="showcase unpack">
    <h2 class="orn">${esc(pack.name)}　${Math.max(1, pending.pos)} / ${len}</h2>
    <div class="carousel">
      <button type="button" data-act="next" class="single ${current ? 'up' : 'down'}" aria-label="${esc(current && charDef ? `${charDef.name}，${FINISH_LABELS[current.finish]}${current.isDup ? '' : '，新获得'}，${primaryLabel}` : '翻牌')}">
        ${deck}
        <span class="turning"><span class="under">${renderCardBack()}</span>${cardFront}</span>
      </button>
    </div>
    <div class="steps">
      <div class="greeting" aria-live="polite">${greeting}</div>
      <button type="button" data-act="next" class="primary">${primaryLabel}</button>
      ${skipBtn}
    </div>
  </div>`;
}

export function renderSpreadGrid(
  theme: ThemeManifest,
  pending: PendingUnpack,
  resultPage: number,
): string {
  const size = pending.cardsPerPack;
  const start = resultPage * size;
  const slice = pending.items.slice(start, start + size);

  return `<div class="loot ${spreadClass(slice.length)}">${slice
    .map((item, idx) => {
      const ch = theme.characters.find((c) => c.id === item.characterId);
      const art = ch?.arts.find((a) => a.id === item.artId) ?? ch?.arts[0];
      if (!ch || !art) return '';
      return `<button type="button" style="--i:${idx}" data-act="read:${esc(theme.id)}:${esc(ch.id)}:${esc(art.id)}:${item.finish}" aria-label="${esc(ch.name)}，${FINISH_LABELS[item.finish]}${item.isDup ? `，重逢 +${item.refund ?? 0} 两` : '，新获得'}">
        <span class="spread-card-wrap">${renderMiniCard(art, item.finish, ch.name)}${renderNewBadge(item, true)}</span>
        <span class="detail">${renderFinishSwatch(item.finish)}${itemIndicator(item)}</span>
      </button>`;
    })
    .join('')}</div>`;
}

export function renderSpreadPager(pending: PendingUnpack, resultPage: number): string {
  if (pending.count <= 1) return '';
  return `<div class="spread-pager">
    <button type="button" data-act="page:-1" aria-label="上一包"${resultPage <= 0 ? ' disabled' : ''}>${iconSvg('left')}</button>
    <span role="status">第 ${resultPage + 1} / ${pending.count} 包</span>
    <button type="button" data-act="page:1" aria-label="下一包"${resultPage >= pending.count - 1 ? ' disabled' : ''}>${iconSvg('right')}</button>
  </div>`;
}

export function renderSummary(
  themes: readonly ThemeManifest[],
  theme: ThemeManifest,
  state: SaveState,
  pending: PendingUnpack,
  resultPage: number,
): string {
  const firstCount = pending.items.filter((n) => n.isFirstCharacter).length;
  const otherNew = pending.items.filter((n) => !n.isDup && !n.isFirstCharacter).length;
  const refundSum = pending.items.reduce((sum, n) => sum + (n.refund ?? 0), 0);

  const tags = [
    firstCount ? `新结识 ${firstCount} 人` : '',
    otherNew ? `新藏 ${otherNew} 张` : '',
    refundSum ? `重逢 +${refundSum} 两` : '',
  ].filter(Boolean);

  const heading = firstCount
    ? refundSum
      ? '新朋旧友'
      : '初相逢'
    : otherNew
      ? '旧友新颜'
      : '故人来';

  const newRels = countUnlockedRelations(state, themes) - pending.relationsBefore;
  const newScenes = countUnlockedScenes(state, themes) - pending.scenesBefore;
  const extraBtns = [
    newRels > 0
      ? `<button type="button" data-act="done:2">新结缘 ${newRels} 段${iconSvg('right')}</button>`
      : '',
    newScenes > 0
      ? `<button type="button" data-act="done:3">新画卷 ${newScenes} 幅${iconSvg('right')}</button>`
      : '',
  ]
    .filter(Boolean)
    .join('');

  return `<section class="summary">
    <h2 class="orn">${heading}</h2>
    <p>${tags.join(' · ') || '本次开包已入册'}</p>
    <div class="spread-area">${renderSpreadGrid(theme, pending, resultPage)}</div>
    ${renderSpreadPager(pending, resultPage)}
    ${extraBtns ? `<div class="unlocks">${extraBtns}</div>` : ''}
    <div class="endactions">
      <button type="button" data-act="done:0" class="secondary">再挑一包</button>
      <button type="button" data-act="done:1" class="primary">翻翻卡册</button>
    </div>
  </section>`;
}
