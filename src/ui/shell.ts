import { getThemesBySpace } from '../content/index.ts';
import type { Finish, SaveSpace, ThemeManifest } from '../content/types.ts';
import {
  isRelationUnlocked,
  isSceneUnlocked,
  setDisplayPreference,
} from '../core/collection.ts';
import { calcHourlyRate, collectOfflineIncome } from '../core/economy.ts';
import type { SaveState } from '../core/types.ts';
import {
  completePendingSummary,
  createFreshState,
  orderPacks,
  revealAllRemaining,
  revealNextCard,
  ripPendingPack,
} from '../core/unpack.ts';
import { getStorageKey, loadSave, persistSave } from '../storage/save.ts';
import { assetUrl } from './assets.ts';
import { createCardViewer } from './card/viewer.ts';
import { attachSwipeController } from './gesture.ts';
import { coinSvg, ensureSvgDefs, esc, fanSvg, iconSvg } from './icons.ts';
import { registerServiceWorker } from './pwa.ts';
import { renderAlbumDirectory, renderAlbumView } from './views/album.ts';
import { renderLinksView } from './views/links.ts';
import {
  fmtSilver,
  renderBuyDialogBody,
  renderPackHome,
  renderSpreadGrid,
  renderSpreadPager,
  renderSummary,
  renderUnpackStage,
} from './views/pack.ts';
import { renderScenesView } from './views/scenes.ts';

const NAV_ITEMS = [
  { icon: 'pack', label: '开包' },
  { icon: 'album', label: '卡册' },
  { icon: 'links', label: '关系' },
  { icon: 'landscape', label: '画卷' },
] as const;

export function mountApp(root: HTMLElement): void {
  ensureSvgDefs();
  document.documentElement.style.setProperty(
    '--bg-lake',
    `url("${new URL(assetUrl('assets/common/lake.png'), document.baseURI).href}")`,
  );

  const reduceMotionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
  const isReducedMotion = (): boolean => reduceMotionQuery.matches;

  let space: SaveSpace = 'demo';
  let themes: readonly ThemeManifest[] = getThemesBySpace(space);
  let tabIndex = 0;
  let buyQuantity = 1;
  let resultPage = 0;
  let locked = false;
  let frozen = false;
  let corruptInfo: { backupKey: string | null; error: string } | null = null;
  let selectedRelationId: string | null = null;
  const albumPageByTheme = new Map<string, number>();
  const sceneIndexByTheme = new Map<string, number>();
  let saveState: SaveState = createFreshState(space, themes, Date.now());
  let toastTimer: number | undefined;

  root.innerHTML = `
    <div id="game">
      <header id="top">
        <h1>${fanSvg()}江湖集<span id="space-badge" class="space-badge">试玩</span></h1>
        <button type="button" data-act="bank" class="money" aria-label="查看钱袋">
          ${coinSvg()}<b id="balance">0</b>两
        </button>
        <button type="button" data-act="menu" id="menu" aria-label="设置与说明">${iconSvg('menu')}</button>
      </header>
      <div id="corrupt-banner" hidden>
        <span>检测到异常存档，已自动备份并冻结写回。</span>
        <button type="button" data-act="reset">处理</button>
      </div>
      <div id="screen"></div>
      <nav aria-label="主导航">
        ${NAV_ITEMS.map(
          (item, i) =>
            `<button type="button" data-act="nav:${i}">${iconSvg(item.icon)}<span>${item.label}</span></button>`,
        ).join('')}
      </nav>
    </div>
    <dialog id="modal"></dialog>
    <div id="notice" role="status" hidden></div>
  `;

  const gameEl = root.querySelector('#game') as HTMLElement;
  const spaceBadge = root.querySelector('#space-badge') as HTMLElement;
  const balanceEl = root.querySelector('#balance') as HTMLElement;
  const menuBtn = root.querySelector('#menu') as HTMLButtonElement;
  const corruptBanner = root.querySelector('#corrupt-banner') as HTMLElement;
  const screenEl = root.querySelector('#screen') as HTMLElement;
  const navEl = root.querySelector('nav') as HTMLElement;
  const modal = root.querySelector('#modal') as HTMLDialogElement;
  const noticeEl = root.querySelector('#notice') as HTMLElement;

  const showToast = (message: string): void => {
    noticeEl.textContent = message;
    noticeEl.hidden = false;
    if (toastTimer !== undefined) window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => {
      noticeEl.hidden = true;
    }, 3000);
  };

  const swController = registerServiceWorker({
    onOfflineReady: () => {
      showToast('离线资源已就绪');
    },
    onUpdateAvailable: () => {
      showToast('有新版本可更新，可在菜单中刷新');
    },
  });

  const getActiveTheme = (): ThemeManifest | undefined => {
    if (themes.length === 0) return undefined;
    return themes.find((t) => t.id === saveState.chosenThemeId) ?? themes[0];
  };

  const getThemeById = (themeId: string): ThemeManifest | undefined =>
    themes.find((t) => t.id === themeId);

  const safePersist = (): void => {
    balanceEl.textContent = fmtSilver(saveState.cash);
    if (frozen) return;
    const res = persistSave(window.localStorage, saveState, { frozen });
    if (!res.ok && res.reason === 'storage_error') {
      showToast('浏览器未能保存本次进度');
    }
  };

  const loadSpace = (nextSpace: SaveSpace): void => {
    space = nextSpace;
    themes = getThemesBySpace(space);
    selectedRelationId = null;
    resultPage = 0;
    const loaded = loadSave(window.localStorage, space, themes, Date.now());
    saveState = loaded.state;
    frozen = loaded.frozen;
    if (loaded.status === 'corrupt') {
      corruptInfo = { backupKey: loaded.backupKey, error: loaded.error };
      showToast('检测到异常存档，已冻结自动覆盖');
    } else {
      corruptInfo = null;
      if (themes.length > 0) {
        saveState = collectOfflineIncome(saveState, themes, Date.now());
      }
    }
    safePersist();
  };

  const syncFromStorage = (): boolean => {
    if (frozen) return false;
    const key = getStorageKey(space);
    let raw: string | null = null;
    try {
      raw = window.localStorage.getItem(key);
    } catch {
      return false;
    }
    if (!raw) return false;
    const loaded = loadSave(window.localStorage, space, themes, Date.now());
    if (loaded.status !== 'ok') return false;
    const changed =
      JSON.stringify(loaded.state.pending) !== JSON.stringify(saveState.pending) ||
      JSON.stringify(loaded.state.book) !== JSON.stringify(saveState.book) ||
      JSON.stringify(loaded.state.display) !== JSON.stringify(saveState.display) ||
      loaded.state.chosenThemeId !== saveState.chosenThemeId;
    saveState = loaded.state;
    balanceEl.textContent = fmtSilver(saveState.cash);
    if (changed) {
      if (modal.open) modal.close();
      if (viewer.isOpen()) viewer.close();
      render(false);
      return true;
    }
    return false;
  };

  const settleMoney = (): void => {
    if (syncFromStorage() || frozen || themes.length === 0) return;
    saveState = collectOfflineIncome(saveState, themes, Date.now());
    safePersist();
  };

  const openModal = (title: string, body: string, wide = false): void => {
    modal.classList.toggle('wide', wide);
    modal.innerHTML =
      `<button type="button" data-act="close" class="close" aria-label="关闭">${iconSvg('close')}</button>` +
      `<h2 class="orn">${esc(title)}</h2>${body}`;
    if (!modal.open) modal.showModal();
  };

  modal.addEventListener('click', (e) => {
    if (e.target === modal) {
      const r = modal.getBoundingClientRect();
      if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) {
        modal.close();
      }
    }
  });
  modal.addEventListener('close', () => modal.classList.remove('wide'));

  const viewer = createCardViewer({
    getState: () => saveState,
    getTheme: getThemeById,
    onPinDisplay: (characterId, artId, finish) => {
      try {
        saveState = setDisplayPreference(saveState, characterId, artId, finish);
        safePersist();
        render(false);
      } catch (err) {
        showToast(err instanceof Error ? err.message : '设置展示失败');
      }
    },
    onToast: showToast,
    onClose: () => {
      gameEl.hidden = false;
      render(false);
    },
  });
  root.append(viewer.element);

  const runMotion = (
    el: Element | null,
    frames: Keyframe[],
    duration: number,
    delay = 0,
  ): Animation | undefined => {
    if (!el || isReducedMotion() || typeof el.animate !== 'function') return undefined;
    return el.animate(frames, {
      duration,
      delay,
      easing: 'cubic-bezier(.2,.72,.22,1)',
      fill: 'backwards',
    });
  };

  const playCardRevealAnimation = (action: 'tear' | 'next' | 'skip'): void => {
    if (isReducedMotion()) return;
    if (action === 'skip') return;
    const turning = screenEl.querySelector('.turning');
    if (turning) {
      runMotion(
        turning,
        [
          { transform: 'rotateY(180deg)' },
          { transform: 'rotateY(92deg) scale(1.04)', offset: 0.45 },
          { transform: 'rotateY(0deg)' },
        ],
        action === 'tear' ? 560 : 480,
      );
      locked = true;
      window.setTimeout(() => {
        locked = false;
      }, 360);
    }
  };

  const render = (write = true): void => {
    spaceBadge.textContent = space === 'demo' ? '试玩' : '正式';
    corruptBanner.hidden = !corruptInfo;
    balanceEl.textContent = fmtSilver(saveState.cash);

    const activeTheme = getActiveTheme();
    const pending = saveState.pending;
    const inUnpack = Boolean(pending && tabIndex === 0);
    const inRecap = Boolean(inUnpack && pending?.finished);
    gameEl.classList.toggle('recap', inRecap);
    navEl.hidden = inUnpack && !pending?.finished;
    menuBtn.innerHTML = navEl.hidden ? '暂离' : iconSvg('menu');
    menuBtn.setAttribute('aria-label', navEl.hidden ? '暂离' : '设置与说明');

    navEl.querySelectorAll('button').forEach((btn, i) => {
      btn.setAttribute('aria-current', String(i === tabIndex));
      const labelSpan = btn.querySelector('span');
      if (labelSpan) {
        labelSpan.textContent = i === 0 && pending && tabIndex !== 0 ? '继续' : NAV_ITEMS[i].label;
      }
    });

    if (!activeTheme) {
      screenEl.innerHTML = `<div class="empty-space">
        ${fanSvg()}
        <h2 class="orn">正式书卷待启封</h2>
        <p>当前正式空间尚未接入书卷。你可以先在试玩空间《春茶渡》体验开包与收藏。</p>
        <button type="button" data-act="space:demo" class="secondary">进入试玩 · 春茶渡</button>
      </div>`;
      if (write) safePersist();
      return;
    }

    if (inUnpack && pending) {
      const pendingTheme = getThemeById(pending.themeId) ?? activeTheme;
      screenEl.innerHTML = pending.finished
        ? renderSummary(themes, pendingTheme, saveState, pending, resultPage)
        : renderUnpackStage(pendingTheme, pending);
    } else if (tabIndex === 0) {
      screenEl.innerHTML = renderPackHome(activeTheme, saveState);
    } else if (tabIndex === 1) {
      const page = albumPageByTheme.get(activeTheme.id) ?? 0;
      screenEl.innerHTML = renderAlbumView(themes, activeTheme, saveState, page);
    } else if (tabIndex === 2) {
      const { html, activeRelationId } = renderLinksView(
        themes,
        activeTheme,
        saveState,
        selectedRelationId,
      );
      selectedRelationId = activeRelationId;
      screenEl.innerHTML = html;
    } else {
      const idx = sceneIndexByTheme.get(activeTheme.id) ?? 0;
      screenEl.innerHTML = renderScenesView(themes, activeTheme, saveState, idx);
    }

    if (write) safePersist();
  };

  const openBuyModal = (): void => {
    const theme = getActiveTheme();
    if (!theme || theme.packs.length === 0) return;
    const savedPackId = saveState.chosenPackByTheme[theme.id];
    const pack = theme.packs.find((p) => p.id === savedPackId) ?? theme.packs[0];
    if (!pack.allowedCounts.includes(buyQuantity)) {
      buyQuantity = pack.allowedCounts[0] ?? 1;
    }
    openModal(pack.name, renderBuyDialogBody(pack, buyQuantity, saveState.cash));
  };

  const cyclePack = (step: number): void => {
    const theme = getActiveTheme();
    if (!theme || theme.packs.length < 2) return;
    const curId = saveState.chosenPackByTheme[theme.id];
    const idx = Math.max(
      0,
      theme.packs.findIndex((p) => p.id === curId),
    );
    const nextPack = theme.packs[(idx + step + theme.packs.length) % theme.packs.length];
    saveState = {
      ...saveState,
      chosenPackByTheme: { ...saveState.chosenPackByTheme, [theme.id]: nextPack.id },
    };
    render();
    runMotion(
      screenEl.querySelector('.mainpack'),
      [{ opacity: 0.72, transform: `translateX(${step * 24}px) scale(.96)` }, { opacity: 1, transform: 'none' }],
      260,
    );
  };

  const changeSpreadPage = (step: number): void => {
    const p = saveState.pending;
    if (!p?.finished || p.count < 2) return;
    const nextPage = resultPage + step;
    if (nextPage < 0 || nextPage >= p.count) return;
    resultPage = nextPage;
    const theme = getThemeById(p.themeId) ?? getActiveTheme();
    if (!theme) return;
    const area = screenEl.querySelector('.spread-area');
    const pagerEl = screenEl.querySelector('.spread-pager');
    if (area) {
      area.innerHTML = renderSpreadGrid(theme, p, resultPage);
      runMotion(area, [{ opacity: 0.25, transform: `translateX(${step * 8}%)` }, { opacity: 1, transform: 'none' }], 220);
    }
    if (pagerEl) {
      pagerEl.outerHTML = renderSpreadPager(p, resultPage);
    }
  };

  const shiftAlbumPage = (step: number): void => {
    const theme = getActiveTheme();
    if (!theme || theme.characters.length < 2) return;
    const cur = albumPageByTheme.get(theme.id) ?? 0;
    const next = (cur + step + theme.characters.length) % theme.characters.length;
    albumPageByTheme.set(theme.id, next);
    render(false);
    runMotion(
      screenEl.querySelector('.album-stage'),
      [{ opacity: 0.35, transform: `translateX(${step * 18}px)` }, { opacity: 1, transform: 'none' }],
      200,
    );
  };

  const moveRelation = (step: number, charId?: string): void => {
    const theme = getActiveTheme();
    if (!theme) return;
    let unlocked = theme.relations
      .slice()
      .sort((a, b) => a.order - b.order)
      .filter((r) => isRelationUnlocked(saveState, r));
    if (charId) {
      const involving = unlocked.filter((r) => r.members.includes(charId));
      if (involving.length === 0) {
        handleOpenCard(theme.id, charId);
        return;
      }
      unlocked = involving;
    }
    if (unlocked.length === 0) return;
    const idx = unlocked.findIndex((r) => r.id === selectedRelationId);
    selectedRelationId =
      idx < 0 ? unlocked[0].id : unlocked[(idx + step + unlocked.length) % unlocked.length].id;
    render(false);
  };

  const handleOpenCard = (
    themeId: string,
    characterId: string,
    artId?: string,
    finish?: Finish,
    demoCompare = false,
  ): void => {
    gameEl.hidden = true;
    viewer.open({ themeId, characterId, artId, finish, demoCompare });
  };

  const handleAction = (action: string): void => {
    if (locked || syncFromStorage()) return;
    const parts = action.split(':');
    const what = parts[0];
    const arg = parts[1];
    const numArg = Number(arg);

    switch (what) {
      case 'menu': {
        if (navEl.hidden) {
          tabIndex = 1;
          render(false);
          return;
        }
        const updateBtn = swController.hasPendingUpdate()
          ? '<button type="button" data-act="update-app">更新至最新版本</button>'
          : '';
        const sampleBtn =
          space === 'demo'
            ? '<button type="button" data-act="sample">唐小满 · 三种工艺对照</button>'
            : '';
        openModal(
          '江湖小记',
          `<div class="options">
            ${updateBtn}
            ${sampleBtn}
            <button type="button" data-act="bank">钱袋</button>
            <button type="button" data-act="rules">开包规则</button>
            <button type="button" data-act="space:${space === 'demo' ? 'main' : 'demo'}">切换至${space === 'demo' ? '正式书卷' : '试玩 · 春茶渡'}</button>
            <button type="button" data-act="reset">重置当前空间进度</button>
          </div>
          <small>当前空间：${space === 'demo' ? '试玩' : '正式'} · 进度仅保存在本机浏览器</small>`,
        );
        return;
      }
      case 'update-app':
        modal.close();
        swController.applyUpdate();
        return;
      case 'close':
        modal.close();
        return;
      case 'rules':
        openModal(
          '开包规则',
          `<p>同一包里，人物各不相同。普卡 90%，闪卡 9%，金卡 1%。</p>
           <p>典藏包若全是普卡，其中一张会换成闪卡或金卡，比例为 9 比 1。</p>
           <p>同一人物、同一画面版本且同一工艺再次相逢，普卡得 2 两，闪卡 5 两，金卡 15 两。</p>`,
        );
        return;
      case 'bank': {
        settleMoney();
        const hourly = themes.length > 0 ? calcHourlyRate(saveState, themes) : 0;
        openModal(
          '钱袋',
          `<div class="bankvalue">${coinSvg()}${fmtSilver(saveState.cash)} 两</div>
           <p class="center">每小时 +${hourly} 两，离线最多攒 7 天。</p>
           <details>
             <summary>收入明细</summary>
             <p>每小时基础 20 两。每位人物加 0.2 两，闪卡加 0.1 两，金卡加 0.3 两。每段缘分加 0.1 两，每幅画卷加 1 两。</p>
           </details>`,
        );
        return;
      }
      case 'reset': {
        const note = corruptInfo
          ? `<p class="dialog-note">检测到异常存档已备份至 ${esc(corruptInfo.backupKey ?? '本机备份')}。确认重置后将启用全新进度。</p>`
          : '';
        openModal(
          space === 'demo' ? '重置试玩进度' : '重置正式进度',
          `<p class="center">当前空间的收藏、未拆完卡包与银两都会清空，并重新发放 1,200 两。</p>
           ${note}
           <button type="button" data-act="close" class="secondary">取消</button>
           <button type="button" data-act="clear" class="secondary">确认重置</button>`,
        );
        return;
      }
      case 'clear':
        modal.close();
        frozen = false;
        corruptInfo = null;
        saveState = createFreshState(space, themes, Date.now());
        selectedRelationId = null;
        resultPage = 0;
        tabIndex = 0;
        albumPageByTheme.clear();
        sceneIndexByTheme.clear();
        render();
        return;
      case 'space': {
        modal.close();
        const nextSpace: SaveSpace = arg === 'main' ? 'main' : 'demo';
        loadSpace(nextSpace);
        tabIndex = 0;
        render(false);
        return;
      }
      case 'sample':
        modal.close();
        handleOpenCard('theme_chuncha', 'char_tang', 'art_default', 'gold', true);
        return;
      case 'nav':
        if (saveState.pending?.finished) {
          saveState = completePendingSummary(saveState);
          safePersist();
        }
        tabIndex = numArg;
        render(false);
        return;
      case 'theme':
        if (getThemeById(arg)) {
          saveState = { ...saveState, chosenThemeId: arg };
          selectedRelationId = null;
          render();
        }
        return;
      case 'pick':
        cyclePack(numArg);
        return;
      case 'jump': {
        const theme = getActiveTheme();
        const target = theme?.packs[numArg];
        if (theme && target) {
          saveState = {
            ...saveState,
            chosenPackByTheme: { ...saveState.chosenPackByTheme, [theme.id]: target.id },
          };
          render();
        }
        return;
      }
      case 'buy':
        buyQuantity = 1;
        settleMoney();
        openBuyModal();
        return;
      case 'qty':
        buyQuantity = numArg;
        openBuyModal();
        return;
      case 'pay': {
        modal.close();
        const theme = getActiveTheme();
        if (!theme) return;
        const packId = saveState.chosenPackByTheme[theme.id] ?? theme.packs[0]?.id;
        try {
          saveState = orderPacks(
            saveState,
            themes,
            theme.id,
            packId,
            buyQuantity,
            Date.now(),
            Math.random,
          );
          resultPage = 0;
          safePersist();
          for (const item of saveState.pending!.items.slice(0, 5)) {
            const ch = theme.characters.find((c) => c.id === item.characterId);
            const art = ch?.arts.find((a) => a.id === item.artId) ?? ch?.arts[0];
            if (art) {
              const pre = new Image();
              pre.src = assetUrl(art.image);
            }
          }
          render(false);
        } catch (err) {
          showToast(err instanceof Error ? err.message : '购买失败');
        }
        return;
      }
      case 'tear':
      case 'next':
      case 'skip': {
        const p = saveState.pending;
        if (!p || p.finished) return;
        if (what === 'tear' && p.ripped) return;
        const theme = getThemeById(p.themeId) ?? getActiveTheme();
        if (!theme) return;
        const now = Date.now();
        saveState = collectOfflineIncome(saveState, themes, now);
        if (what === 'tear') {
          saveState = ripPendingPack(saveState);
          saveState = revealNextCard(saveState, theme, now, Math.random);
        } else if (what === 'skip') {
          saveState = revealAllRemaining(saveState, theme, now, Math.random);
          resultPage = 0;
        } else {
          saveState = ripPendingPack(saveState);
          saveState = revealNextCard(saveState, theme, now, Math.random);
          if (saveState.pending?.finished) resultPage = 0;
        }
        safePersist();
        render(false);
        playCardRevealAnimation(what);
        return;
      }
      case 'page':
        changeSpreadPage(numArg);
        return;
      case 'done':
        saveState = completePendingSummary(saveState);
        resultPage = 0;
        tabIndex = numArg;
        safePersist();
        render(false);
        return;
      case 'album-page':
        shiftAlbumPage(numArg);
        return;
      case 'album-dir': {
        const theme = getActiveTheme();
        if (!theme) return;
        const page = albumPageByTheme.get(theme.id) ?? 0;
        openModal(
          `${theme.name} · 目录`,
          renderAlbumDirectory(theme, saveState, page),
        );
        return;
      }
      case 'album-jump': {
        const theme = getActiveTheme();
        if (theme) {
          albumPageByTheme.set(theme.id, numArg);
        }
        modal.close();
        render(false);
        return;
      }
      case 'read': {
        const themeId = parts[1];
        const characterId = parts[2];
        const artId = parts[3] || undefined;
        const finish = (parts[4] as Finish | undefined) || undefined;
        handleOpenCard(themeId, characterId, artId, finish, false);
        return;
      }
      case 'person':
        moveRelation(1, arg);
        return;
      case 'move':
        moveRelation(numArg);
        return;
      case 'bond': {
        const theme = getActiveTheme();
        const rel = theme?.relations.find((r) => r.id === arg);
        if (rel && isRelationUnlocked(saveState, rel)) {
          selectedRelationId = rel.id;
          render(false);
        }
        return;
      }
      case 'scene': {
        const theme = getActiveTheme();
        if (!theme || theme.scenes.length < 2) return;
        const cur = sceneIndexByTheme.get(theme.id) ?? 0;
        sceneIndexByTheme.set(
          theme.id,
          (cur + numArg + theme.scenes.length) % theme.scenes.length,
        );
        render(false);
        return;
      }
      case 'zoom': {
        const theme = getActiveTheme();
        if (!theme) return;
        const scenes = theme.scenes.slice().sort((a, b) => a.order - b.order);
        const scene = scenes[numArg];
        if (!scene || !isSceneUnlocked(saveState, scene)) return;
        openModal(
          scene.title,
          `<div class="panorama"><img src="${esc(assetUrl(scene.image))}" alt="${esc(scene.title)}"></div>
           <button type="button" data-act="close" class="secondary">收起画卷</button>`,
          true,
        );
        return;
      }
    }
  };

  const resetVisualDrag = (): void => {
    const turning = screenEl.querySelector<HTMLElement>('.turning');
    if (turning) {
      turning.style.removeProperty('translate');
      turning.style.removeProperty('rotate');
    }
    const sealed = screenEl.querySelector<HTMLElement>('.sealed');
    if (sealed) {
      sealed.style.removeProperty('--pull');
      sealed.style.removeProperty('--lift');
      sealed.style.removeProperty('--tilt');
    }
  };

  const swipe = attachSwipeController({
    root: screenEl,
    selector: '.carousel, .spread-area, .album-stage, .social, .landscapes',
    isLocked: () => locked,
    isReducedMotion,
    onDrag: (dx) => {
      if (tabIndex !== 0 || !saveState.pending || saveState.pending.finished) return;
      const turning = screenEl.querySelector<HTMLElement>('.up .turning');
      if (turning && Math.abs(dx) > 5) {
        const ratio = Math.max(-1, Math.min(1, dx / Math.max(1, turning.offsetWidth)));
        turning.style.translate = `${ratio * 42}% ${-Math.abs(ratio) * 3}%`;
        turning.style.rotate = `${ratio * 9}deg`;
        return;
      }
      const sealed = screenEl.querySelector<HTMLElement>('.sealed');
      if (sealed) {
        const ratio = Math.max(-1, Math.min(1, dx / Math.max(1, sealed.offsetWidth)));
        sealed.style.setProperty('--pull', `${ratio * 18}%`);
        sealed.style.setProperty('--lift', `${-Math.abs(ratio) * 100}%`);
        sealed.style.setProperty('--tilt', `${ratio * 8}deg`);
      }
    },
    onReset: resetVisualDrag,
    onSwipe: (dir) => {
      resetVisualDrag();
      if (tabIndex === 0) {
        if (saveState.pending?.finished) changeSpreadPage(dir);
        else if (saveState.pending) handleAction(saveState.pending.ripped ? 'next' : 'tear');
        else cyclePack(dir);
      } else if (tabIndex === 1) {
        shiftAlbumPage(dir);
      } else if (tabIndex === 2) {
        moveRelation(dir);
      } else if (tabIndex === 3) {
        handleAction(`scene:${dir}`);
      }
    },
  });

  root.addEventListener('click', (e) => {
    const btn = (e.target as Element).closest<HTMLElement>('[data-act]');
    if (!btn) return;
    if (e.detail > 0 && swipe.shouldIgnoreClick()) return;
    const act = btn.dataset.act;
    if (act) handleAction(act);
  });

  window.addEventListener('storage', (e) => {
    if (e.key === getStorageKey(space)) syncFromStorage();
  });

  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) settleMoney();
  });

  window.setInterval(() => {
    if (!document.hidden) settleMoney();
  }, 30_000);

  document.addEventListener('keydown', (e) => {
    if (modal.open || viewer.isOpen()) return;
    if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
      const step = e.key === 'ArrowRight' ? 1 : -1;
      if (tabIndex === 0) {
        if (saveState.pending?.finished) changeSpreadPage(step);
        else if (!saveState.pending) cyclePack(step);
      } else if (tabIndex === 1) {
        shiftAlbumPage(step);
      } else if (tabIndex === 2) {
        moveRelation(step);
      } else if (tabIndex === 3) {
        handleAction(`scene:${step}`);
      }
    }
  });

  loadSpace('demo');
  render(false);
}
