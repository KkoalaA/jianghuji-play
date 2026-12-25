import { FINISHES, FINISH_LABELS } from '../../content/types.ts';
import type { ArtVariant, CharacterDef, Finish, ThemeManifest } from '../../content/types.ts';
import { getDisplayCard, getOwnedForCharacter } from '../../core/collection.ts';
import type { SaveState } from '../../core/types.ts';
import { assetUrl } from '../assets.ts';
import { playFlip, playTap } from '../audio.ts';
import { CARD_DRAG_THRESHOLD_PX } from '../gesture.ts';
import { esc, fanSvg, iconSvg } from '../icons.ts';
import { applyCalligraphyMask } from './mask.ts';
import { createFrameMarkup } from './metal.ts';

export interface CardViewerCallbacks {
  getState: () => SaveState;
  getTheme: (themeId: string) => ThemeManifest | undefined;
  onPinDisplay: (characterId: string, artId: string, finish: Finish) => void;
  onToast: (message: string) => void;
  onClose: () => void;
}

export interface OpenCardOptions {
  themeId: string;
  characterId: string;
  artId?: string;
  finish?: Finish;
  demoCompare?: boolean;
}

export interface CardViewer {
  readonly element: HTMLElement;
  isOpen(): boolean;
  open(options: OpenCardOptions): void;
  close(): void;
  refreshPinState(): void;
}

interface CardSlot {
  finish: Finish;
  holder: HTMLElement;
  target: HTMLElement;
  pivot: HTMLElement;
  frontImg: HTMLImageElement;
  frontFace: HTMLElement;
  backFace: HTMLElement;
  titleBtn: HTMLButtonElement;
  readingEl: HTMLElement;
  readbarEl: HTMLElement;
  stars: Array<{ u: number; v: number; el: HTMLElement }>;
}

const STAR_COORDS: ReadonlyArray<[number, number]> = [
  [0.13, 0.5], [0.17, 0.26], [0.32, 0.21], [0.67, 0.4], [0.8, 0.21], [0.91, 0.54],
  [0.65, 0.69], [0.2, 0.63], [0.76, 0.75], [0.54, 0.31], [0.61, 0.53], [0.29, 0.77],
  [0.9, 0.13], [0.11, 0.38], [0.75, 0.9], [0.3, 0.9], [0.68, 0.09], [0.47, 0.45],
  [0.48, 0.9], [0.87, 0.64], [0.12, 0.73], [0.46, 0.74], [0.78, 0.32],
];

const clamp = (n: number, lo = -1, hi = 1): number => Math.max(lo, Math.min(hi, n));

interface DeviceOrientationEventWithPermission extends DeviceOrientationEvent {
  requestPermission?: () => Promise<'granted' | 'denied'>;
}

function getOrientationPermissionFn(): (() => Promise<'granted' | 'denied'>) | undefined {
  if (typeof DeviceOrientationEvent === 'undefined') return undefined;
  const ctor = DeviceOrientationEvent as unknown as DeviceOrientationEventWithPermission;
  return typeof ctor.requestPermission === 'function' ? ctor.requestPermission.bind(ctor) : undefined;
}

export function createCardViewer(callbacks: CardViewerCallbacks): CardViewer {
  const viewer = document.createElement('main');
  viewer.id = 'viewer';
  viewer.hidden = true;
  viewer.innerHTML = `
    <header>
      <button type="button" id="leave">‹ 返回</button>
      <h1 id="viewer-brand">${fanSvg()}江湖集</h1>
      <button type="button" id="compareBtn" aria-pressed="false">
        <svg aria-hidden="true"><use href="#compare"/></svg>
        <span>三卡对照</span>
      </button>
    </header>
    <section id="stage"></section>
    <footer>
      <div id="turns"></div>
      <div id="art-variants" role="group" aria-label="切换立绘版本" hidden></div>
      <div id="finishes" role="group" aria-label="选择卡片工艺">
        ${FINISHES.map(
          (f) => `<button type="button" data-finish="${f}" aria-pressed="false"><i></i>${FINISH_LABELS[f]}</button>`,
        ).join('')}
      </div>
      <button type="button" id="pin" hidden></button>
      <div class="actions">
        <button type="button" id="auto" aria-pressed="true">
          <svg aria-hidden="true"><use href="#pause"/></svg><span>暂停流光</span>
        </button>
        <button type="button" id="flipBtn">
          <svg aria-hidden="true"><use href="#flip"/></svg><span>读小传</span>
        </button>
        <button type="button" id="gyro" aria-pressed="false" hidden>
          <svg aria-hidden="true"><use href="#phone"/></svg><span>重力感应</span>
        </button>
      </div>
    </footer>
  `;

  const stage = viewer.querySelector('#stage') as HTMLElement;
  const leaveBtn = viewer.querySelector('#leave') as HTMLButtonElement;
  const brandTitle = viewer.querySelector('#viewer-brand') as HTMLElement;
  const turnsEl = viewer.querySelector('#turns') as HTMLElement;
  const compareBtn = viewer.querySelector('#compareBtn') as HTMLButtonElement;
  const artBar = viewer.querySelector('#art-variants') as HTMLElement;
  const finishBtns = [...viewer.querySelectorAll<HTMLButtonElement>('#finishes button')];
  const pinBtn = viewer.querySelector('#pin') as HTMLButtonElement;
  const autoBtn = viewer.querySelector('#auto') as HTMLButtonElement;
  const flipBtn = viewer.querySelector('#flipBtn') as HTMLButtonElement;
  const gyroBtn = viewer.querySelector('#gyro') as HTMLButtonElement;

  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const canTilt =
    typeof window !== 'undefined' &&
    'DeviceOrientationEvent' in window &&
    navigator.maxTouchPoints > 0 &&
    window.isSecureContext;

  let currentTheme: ThemeManifest | null = null;
  let currentChar: CharacterDef | null = null;
  let currentArtId = '';
  let selectedFinish: Finish = 'paper';
  let demoCompare = false;
  let compare = false;
  let back = false;
  let auto = !reduceMotion;
  let sensor = false;
  let sensorBase: [number, number] | null = null;
  let drag: { id: number; sx: number; sy: number; x: number; y: number; moved: boolean } | null = null;
  let x = 0;
  let y = 0.06;
  let tx = 0;
  let ty = 0.06;
  let phase = 0.42;
  let busyUntil = 0;
  let holdUntil = 0;
  let bookmark = 0;
  let prevKey = '';
  let lastFrame = 0;
  let rafId = 0;
  let previousFocus: HTMLElement | null = null;

  const updateButtonLabel = (btn: HTMLButtonElement, text: string, iconId?: string): void => {
    const span = btn.querySelector('span');
    if (span) span.textContent = text;
    if (iconId) {
      btn.querySelector('use')?.setAttribute('href', `#${iconId}`);
    }
  };

  const syncReadingProgress = (slot: CardSlot, restore = false): void => {
    if (!back || !slot.holder.classList.contains('active')) return;
    const range = Math.max(slot.readingEl.scrollHeight - slot.readingEl.clientHeight, 0);
    if (restore) slot.readingEl.scrollTop = range * bookmark;
    if (range > 0) bookmark = clamp(slot.readingEl.scrollTop / range, 0, 1);
    slot.readbarEl.style.transform = `scaleX(${range ? bookmark : 1})`;
  };

  const slots: CardSlot[] = FINISHES.map((finish) => {
    const holder = document.createElement('div');
    holder.className = `holder ${finish}`;
    holder.innerHTML = `
      <div class="target" role="button" tabindex="0">
        <div class="pivot">
          <div class="spin">
            <div class="front face">
              <img alt="" draggable="false">
              <div class="film"></div>
              <div class="gleam"></div>
              <div class="stars"></div>
              <div class="metal" aria-hidden="true">${finish === 'paper' ? '' : createFrameMarkup(finish === 'gold')}</div>
              <div class="lettering"></div>
            </div>
            <div class="back face" aria-hidden="true">
              <div class="bcontent">
                <button type="button" class="booktitle" tabindex="-1">
                  <svg class="backfan" aria-hidden="true"><use href="#fan"/></svg>
                  <span></span>
                  <small></small>
                </button>
                <div class="readbar" aria-hidden="true"><i></i></div>
                <article class="reading" tabindex="-1"></article>
              </div>
            </div>
          </div>
        </div>
      </div>
      <div class="caption">${FINISH_LABELS[finish]}</div>
    `;

    const target = holder.querySelector('.target') as HTMLElement;
    const pivot = holder.querySelector('.pivot') as HTMLElement;
    const frontImg = holder.querySelector('.front img') as HTMLImageElement;
    const frontFace = holder.querySelector('.front') as HTMLElement;
    const backFace = holder.querySelector('.back') as HTMLElement;
    const titleBtn = holder.querySelector('.booktitle') as HTMLButtonElement;
    const readingEl = holder.querySelector('.reading') as HTMLElement;
    const readbarEl = holder.querySelector('.readbar i') as HTMLElement;
    const starsContainer = holder.querySelector('.stars') as HTMLElement;

    const stars: Array<{ u: number; v: number; el: HTMLElement }> = [];
    if (finish === 'silver') {
      STAR_COORDS.forEach(([u, v], idx) => {
        const star = document.createElement('b');
        star.style.left = `${100 * u}%`;
        star.style.top = `${100 * v}%`;
        star.style.width = `${1.7 + ((idx * 7) % 13) * 0.2}%`;
        starsContainer.append(star);
        stars.push({ u, v, el: star });
      });
    }

    const slot: CardSlot = {
      finish,
      holder,
      target,
      pivot,
      frontImg,
      frontFace,
      backFace,
      titleBtn,
      readingEl,
      readbarEl,
      stars,
    };

    readingEl.addEventListener('scroll', () => syncReadingProgress(slot), { passive: true });
    titleBtn.addEventListener('click', () => {
      if (back) toggleFlip();
    });

    target.addEventListener('pointerdown', (e) => {
      if (back || e.button !== 0 || drag) return;
      target.setPointerCapture(e.pointerId);
      drag = { id: e.pointerId, sx: e.clientX, sy: e.clientY, x, y, moved: false };
    });

    target.addEventListener('pointermove', (e) => {
      if (back) return;
      if (drag && drag.id === e.pointerId) {
        const dx = e.clientX - drag.sx;
        const dy = e.clientY - drag.sy;
        if (!drag.moved && Math.hypot(dx, dy) < CARD_DRAG_THRESHOLD_PX) return;
        drag.moved = true;
        tx = clamp(drag.x + dx / (target.offsetWidth * 0.42));
        ty = clamp(drag.y + dy / (target.offsetHeight * 0.4));
      } else if (!drag && !sensor && e.pointerType === 'mouse') {
        const r = target.getBoundingClientRect();
        holdUntil = performance.now() + 700;
        tx = clamp((2 * (e.clientX - r.left)) / r.width - 1);
        ty = clamp((2 * (e.clientY - r.top)) / r.height - 1);
      }
    });

    target.addEventListener('pointerup', (e) => {
      if (back || drag?.id !== e.pointerId) return;
      const moved = drag.moved;
      drag = null;
      holdUntil = performance.now() + 900;
      if (!moved) {
        if (compare) {
          selectedFinish = finish;
          compare = false;
          syncUi();
        } else {
          toggleFlip();
        }
      }
    });

    target.addEventListener('lostpointercapture', (e) => {
      if (drag?.id === e.pointerId) drag = null;
    });

    target.addEventListener('keydown', (e) => {
      if (back) return;
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        if (compare) {
          selectedFinish = finish;
          compare = false;
          syncUi();
        } else {
          toggleFlip();
        }
      }
    });

    stage.append(holder);
    return slot;
  });

  const activeSlot = (): CardSlot => slots[FINISHES.indexOf(selectedFinish)];

  const handleOrientation = (e: DeviceOrientationEvent): void => {
    if (e.beta == null || e.gamma == null || !sensor) return;
    if (!sensorBase) sensorBase = [e.gamma, e.beta];
    if (drag || back || (!compare && selectedFinish === 'paper') || performance.now() < holdUntil) {
      return;
    }
    const angle = ((screen.orientation?.angle ?? 0) * Math.PI) / 180;
    const dx = e.gamma - sensorBase[0];
    const dy = e.beta - sensorBase[1];
    tx = clamp((dx * Math.cos(angle) + dy * Math.sin(angle)) / 22);
    ty = clamp((dy * Math.cos(angle) - dx * Math.sin(angle)) / 24);
  };

  const disableSensor = (): void => {
    sensor = false;
    sensorBase = null;
    window.removeEventListener('deviceorientation', handleOrientation);
  };

  const refreshPinState = (): void => {
    if (viewer.hidden || !currentChar || demoCompare || back) {
      pinBtn.hidden = true;
      return;
    }
    const state = callbacks.getState();
    const owned = getOwnedForCharacter(state, currentChar.id);
    if (owned.length < 2) {
      pinBtn.hidden = true;
      return;
    }
    const displayed = getDisplayCard(state, currentChar.id);
    const isPinned =
      displayed?.artId === currentArtId && displayed?.finish === selectedFinish;
    pinBtn.hidden = false;
    pinBtn.disabled = isPinned;
    pinBtn.setAttribute('aria-pressed', String(isPinned));
    pinBtn.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 3h12v18l-6-4-6 4Z" fill="${isPinned ? 'currentColor' : 'none'}"/></svg>${isPinned ? '卡册展示中' : '设为卡册展示'}`;
  };

  const refreshArtAndFinishButtons = (): void => {
    if (!currentChar) return;
    const state = callbacks.getState();
    const owned = getOwnedForCharacter(state, currentChar.id);

    if (demoCompare) {
      artBar.hidden = true;
      finishBtns.forEach((btn) => {
        btn.hidden = false;
      });
      return;
    }

    const ownedArtIds = new Set(owned.map((card) => card.artId));
    const ownedArts = currentChar.arts.filter((art) => ownedArtIds.has(art.id));
    if (ownedArts.length >= 2) {
      artBar.hidden = false;
      artBar.innerHTML = ownedArts
        .map(
          (art) =>
            `<button type="button" data-art="${esc(art.id)}" aria-pressed="${String(art.id === currentArtId)}">${esc(art.label)}</button>`,
        )
        .join('');
    } else {
      artBar.hidden = true;
      artBar.innerHTML = '';
    }

    const ownedFinishes = new Set(
      owned.filter((card) => card.artId === currentArtId).map((card) => card.finish),
    );
    finishBtns.forEach((btn) => {
      const f = btn.dataset.finish as Finish;
      btn.hidden = !ownedFinishes.has(f);
    });
  };

  const syncUi = (): void => {
    document.body.classList.toggle('reading-mode', back);
    document.body.classList.toggle('multi', compare);
    stage.classList.toggle('reversed', back);

    compareBtn.setAttribute('aria-pressed', String(compare));
    updateButtonLabel(compareBtn, compare ? '单卡赏鉴' : '三卡对照', compare ? 'one' : 'compare');

    const charName = currentChar?.name ?? '';
    slots.forEach((slot) => {
      const isActive = slot.finish === selectedFinish;
      slot.holder.classList.toggle('active', isActive);
      slot.target.setAttribute('role', back ? 'group' : 'button');
      slot.target.tabIndex = back ? -1 : 0;
      slot.readingEl.tabIndex = back && isActive ? 0 : -1;
      slot.titleBtn.tabIndex = back && isActive ? 0 : -1;
      slot.target.setAttribute(
        'aria-label',
        `${charName}${FINISH_LABELS[slot.finish]}${compare ? '，展开查看' : back ? '，人物档案' : '，读小传'}`,
      );
      slot.frontFace.setAttribute('aria-hidden', String(back));
      slot.backFace.setAttribute('aria-hidden', String(!back));
    });

    finishBtns.forEach((btn) => {
      const f = btn.dataset.finish as Finish;
      btn.setAttribute('aria-pressed', String(!compare && f === selectedFinish));
    });

    if (back) syncReadingProgress(activeSlot(), true);

    autoBtn.hidden = !compare && selectedFinish === 'paper';
    gyroBtn.hidden = autoBtn.hidden || !canTilt;
    flipBtn.hidden = compare;
    updateButtonLabel(flipBtn, back ? '看正面' : '读小传');
    updateButtonLabel(autoBtn, auto ? '暂停流光' : '自动流光', auto ? 'pause' : 'play');
    autoBtn.setAttribute('aria-pressed', String(auto));
    gyroBtn.setAttribute('aria-pressed', String(sensor));
    updateButtonLabel(gyroBtn, sensor ? '关闭感应' : '重力感应');
    refreshArtAndFinishButtons();
    refreshPinState();
  };

  const toggleFlip = (): void => {
    if (performance.now() < busyUntil) return;
    busyUntil = performance.now() + (reduceMotion ? 100 : 570);
    if (back) syncReadingProgress(activeSlot());
    back = !back;
    drag = null;
    playFlip(back ? 'paper' : selectedFinish, false);
    syncUi();
    const slot = activeSlot();
    if (back) slot.readingEl.focus({ preventScroll: true });
    else slot.target.focus({ preventScroll: true });
  };

  const populateArtAndBio = (character: CharacterDef, art: ArtVariant): void => {
    stage.classList.remove('ready');
    const url = assetUrl(art.image);
    const chaptersHtml =
      character.chapters
        .map(
          (ch) =>
            `<section class="chapter"><h3>${esc(ch.heading)}</h3>${ch.paragraphs.map((p) => `<p>${esc(p)}</p>`).join('')}</section>`,
        )
        .join('') + '<div class="endmark" aria-label="全文完">卷终</div>';

    slots.forEach((slot) => {
      slot.frontImg.src = url;
      slot.frontImg.alt = art.alt || `${character.title}${character.name}`;
      slot.titleBtn.querySelector('span')!.textContent = character.name;
      slot.titleBtn.querySelector('small')!.textContent = character.title;
      slot.titleBtn.setAttribute('aria-label', `${character.name}，返回卡面`);
      slot.readingEl.setAttribute('aria-label', `${character.name}的人物档案`);
      slot.readingEl.innerHTML = chaptersHtml;
      slot.readingEl.scrollTop = 0;
    });

    const leadImg = slots[0].frontImg;
    const runMask = (): void => {
      applyCalligraphyMask(stage, leadImg, () => {
        callbacks.onToast('部分工艺效果暂不可用，不影响翻阅');
      });
    };
    if (leadImg.complete && leadImg.naturalWidth > 0) {
      runMask();
    } else {
      leadImg.onload = runMask;
    }
  };

  const renderTurns = (): void => {
    if (!currentTheme || !currentChar || demoCompare) {
      turnsEl.hidden = true;
      turnsEl.innerHTML = '';
      return;
    }
    const state = callbacks.getState();
    const metChars = currentTheme.characters
      .slice()
      .sort((a, b) => a.order - b.order)
      .filter((ch) => getOwnedForCharacter(state, ch.id).length > 0);
    turnsEl.hidden = false;
    const showArrows = metChars.length >= 2;
    turnsEl.innerHTML = `${showArrows ? `<button type="button" data-turn="-1" aria-label="上一位">${iconSvg('left')}</button>` : ''}<span>${esc(currentChar.name)}</span>${showArrows ? `<button type="button" data-turn="1" aria-label="下一位">${iconSvg('right')}</button>` : ''}`;
  };

  const drawFrame = (t: number): void => {
    if (viewer.hidden) {
      rafId = 0;
      return;
    }
    rafId = requestAnimationFrame(drawFrame);
    if (document.hidden || t - lastFrame < (drag ? 14 : 31)) return;
    const elapsed = clamp(t - lastFrame, 0, 65);
    lastFrame = t;
    if (back && prevKey === 'reading') return;
    if (auto && !drag && t > holdUntil && !back && (compare || selectedFinish !== 'paper')) {
      phase += elapsed * 0.00092;
      tx = 0.67 * Math.sin(phase);
      ty = 0.45 * Math.cos(phase * 0.82);
    }
    const inertia = 1 - Math.exp(-elapsed / (drag ? 41 : 95));
    x += (tx - x) * inertia;
    y += (ty - y) * inertia;
    const key = [x.toFixed(3), y.toFixed(3), compare, selectedFinish, back, Boolean(drag)].join();
    if (key === prevKey) return;
    prevKey = back ? 'reading' : key;

    const sweep = clamp(0.5 + 0.55 * x + 0.18 * y, 0.015, 0.985);
    const rx = back ? 0 : -y * (compare ? 7 : 10);
    const ry = back ? 0 : x * (compare ? 9 : 13);

    for (const slot of slots) {
      if (!compare && slot.finish !== selectedFinish) continue;
      slot.pivot.style.transform =
        back || (!compare && slot.finish === 'paper' && !drag)
          ? 'none'
          : `rotateX(${rx.toFixed(2)}deg) rotateY(${ry.toFixed(2)}deg)`;
      slot.pivot.style.setProperty('--shine', `${(100 * sweep).toFixed(2)}%`);
      slot.pivot.style.setProperty('--alt', `${(50 + 36 * y).toFixed(2)}%`);
      for (const star of slot.stars) {
        const d = Math.abs(star.u + 0.68 * (star.v - 0.5) - (1.84 * sweep - 0.42));
        const s = Math.pow(clamp(1 - d * 4.4, 0, 1), 2);
        star.el.style.setProperty('--s', s.toFixed(2));
      }
    }
  };

  const open = (options: OpenCardOptions): void => {
    const theme = callbacks.getTheme(options.themeId);
    if (!theme) return;
    const character = theme.characters.find((c) => c.id === options.characterId);
    if (!character) return;

    const state = callbacks.getState();
    const owned = getOwnedForCharacter(state, character.id);
    if (!options.demoCompare && owned.length === 0) return;

    previousFocus = document.activeElement as HTMLElement | null;
    currentTheme = theme;
    currentChar = character;
    demoCompare = Boolean(options.demoCompare);
    compare = demoCompare;
    back = false;
    drag = null;
    bookmark = 0;
    busyUntil = 0;
    prevKey = '';

    if (demoCompare) {
      currentArtId = character.defaultArtId;
      selectedFinish = options.finish ?? 'gold';
    } else {
      const displayCard = getDisplayCard(state, character.id) ?? owned[0];
      const requestedArtOwned = options.artId
        ? owned.some((card) => card.artId === options.artId)
        : false;
      currentArtId = requestedArtOwned ? options.artId! : displayCard.artId;
      const artOwnedFinishes = owned
        .filter((card) => card.artId === currentArtId)
        .map((card) => card.finish);
      if (options.finish && artOwnedFinishes.includes(options.finish)) {
        selectedFinish = options.finish;
      } else if (
        displayCard.artId === currentArtId &&
        artOwnedFinishes.includes(displayCard.finish)
      ) {
        selectedFinish = displayCard.finish;
      } else {
        selectedFinish = artOwnedFinishes[0] ?? 'paper';
      }
    }

    const art =
      character.arts.find((a) => a.id === currentArtId) ?? character.arts[0];
    currentArtId = art.id;

    brandTitle.hidden = !demoCompare;
    compareBtn.hidden = !demoCompare;
    stage.setAttribute('aria-label', `${character.name}收藏卡`);

    renderTurns();
    populateArtAndBio(character, art);
    viewer.hidden = false;
    syncUi();
    leaveBtn.focus({ preventScroll: true });
    if (!rafId) {
      lastFrame = performance.now();
      rafId = requestAnimationFrame(drawFrame);
    }
  };

  const close = (): void => {
    disableSensor();
    back = false;
    compare = false;
    drag = null;
    if (rafId) {
      cancelAnimationFrame(rafId);
      rafId = 0;
    }
    viewer.hidden = true;
    document.body.classList.remove('reading-mode', 'multi');
    stage.classList.remove('reversed');
    callbacks.onClose();
    previousFocus?.focus({ preventScroll: true });
    previousFocus = null;
  };

  leaveBtn.addEventListener('click', close);
  flipBtn.addEventListener('click', toggleFlip);
  compareBtn.addEventListener('click', () => {
    compare = !compare;
    back = false;
    syncUi();
  });

  finishBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      playTap();
      selectedFinish = btn.dataset.finish as Finish;
      compare = false;
      back = false;
      phase = 0.42;
      holdUntil = 0;
      prevKey = '';
      syncUi();
    });
  });

  artBar.addEventListener('click', (e) => {
    const btn = (e.target as Element).closest<HTMLButtonElement>('[data-art]');
    if (!btn || !currentChar) return;
    const artId = btn.dataset.art!;
    if (artId === currentArtId) return;
    const owned = getOwnedForCharacter(callbacks.getState(), currentChar.id);
    const finishesForArt = owned
      .filter((card) => card.artId === artId)
      .map((card) => card.finish);
    if (finishesForArt.length === 0) return;
    currentArtId = artId;
    if (!finishesForArt.includes(selectedFinish)) {
      selectedFinish = finishesForArt[0];
    }
    const art = currentChar.arts.find((a) => a.id === artId) ?? currentChar.arts[0];
    back = false;
    prevKey = '';
    populateArtAndBio(currentChar, art);
    syncUi();
  });

  pinBtn.addEventListener('click', () => {
    if (!currentChar || demoCompare) return;
    callbacks.onPinDisplay(currentChar.id, currentArtId, selectedFinish);
    refreshPinState();
  });

  turnsEl.addEventListener('click', (e) => {
    const btn = (e.target as Element).closest<HTMLButtonElement>('[data-turn]');
    if (!btn || !currentTheme || !currentChar) return;
    const step = Number(btn.dataset.turn);
    const state = callbacks.getState();
    const list = currentTheme.characters
      .slice()
      .sort((a, b) => a.order - b.order)
      .filter((ch) => getOwnedForCharacter(state, ch.id).length > 0);
    if (list.length < 2) return;
    const idx = list.findIndex((ch) => ch.id === currentChar!.id);
    const nextChar = list[(idx + step + list.length) % list.length];
    const savedFocus = previousFocus;
    open({ themeId: currentTheme.id, characterId: nextChar.id });
    previousFocus = savedFocus;
  });

  autoBtn.addEventListener('click', () => {
    if (sensor) disableSensor();
    auto = !auto;
    if (!auto) {
      tx = x;
      ty = y;
    }
    holdUntil = 0;
    syncUi();
  });

  gyroBtn.addEventListener('click', async () => {
    if (sensor) {
      disableSensor();
      syncUi();
      return;
    }
    try {
      const requestPermission = getOrientationPermissionFn();
      if (requestPermission && (await requestPermission()) !== 'granted') {
        throw new Error('denied');
      }
      sensor = true;
      auto = false;
      holdUntil = 0;
      syncUi();
      window.addEventListener('deviceorientation', handleOrientation);
      window.setTimeout(() => {
        if (sensor && !sensorBase) {
          disableSensor();
          syncUi();
          callbacks.onToast('未收到倾斜数据，可以拖动卡片赏光');
        }
      }, 2200);
    } catch {
      callbacks.onToast('暂时无法开启感应，可以拖动卡片赏光');
    }
  });

  window.addEventListener('resize', () => {
    if (!viewer.hidden && back) {
      requestAnimationFrame(() => syncReadingProgress(activeSlot(), true));
    }
  });

  document.addEventListener('keydown', (e) => {
    if (viewer.hidden) return;
    if (e.key === 'Escape') {
      if (back) toggleFlip();
      else if (compare && demoCompare) {
        compare = false;
        syncUi();
      } else {
        close();
      }
    } else if (!back && (e.key === 'ArrowRight' || e.key === 'ArrowLeft')) {
      const live = finishBtns.filter((b) => !b.hidden);
      if (live.length < 2) return;
      e.preventDefault();
      const idx = live.findIndex((b) => b.dataset.finish === selectedFinish);
      const next = live[(idx + (e.key === 'ArrowLeft' ? live.length - 1 : 1)) % live.length];
      next?.click();
    }
  });

  return {
    element: viewer,
    isOpen: () => !viewer.hidden,
    open,
    close,
    refreshPinState,
  };
}
