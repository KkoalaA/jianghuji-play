import { FINISH_LABELS } from '../../content/types.ts';
import type { ArtVariant, Finish } from '../../content/types.ts';
import { assetUrl } from '../assets.ts';
import { esc, fanSvg } from '../icons.ts';
import { createFrameMarkup } from './metal.ts';

export function renderCardBack(): string {
  return `<span class="pattern">${fanSvg()}</span>`;
}

export function renderFinishSwatch(finish: Finish, featured = false): string {
  const label = FINISH_LABELS[finish];
  return `<span class="finish-swatch ${finish}${featured ? ' featured' : ''}" role="img" aria-label="${label}" title="${label}"><i></i></span>`;
}

export function renderMiniCard(art: ArtVariant, finish: Finish, alt: string): string {
  const foil =
    finish === 'paper'
      ? ''
      : `<span class="film"></span><span class="gleam"></span><span class="metal">${createFrameMarkup(finish === 'gold')}</span>`;
  return `<span class="mini ${finish}"><span class="front face"><img src="${esc(assetUrl(art.image))}" alt="${esc(alt)}" draggable="false">${foil}</span></span>`;
}
