const ICON_PATHS = {
  pack: 'M5 3h14v18H5z M5 6h14M5 18h14M12 8l3 4-3 4-3-4Z',
  album: 'M2 5q5-2 10 1 5-3 10-1v15q-5-2-10 1-5-3-10-1zM12 6v15M5 8l4 1M5 12l4 1',
  links: 'M12 3a3 3 0 1 0 .1 0M5 15a3 3 0 1 0 .1 0M19 15a3 3 0 1 0 .1 0M8 18h8M6 12l2-4m10 4-2-4',
  landscape: 'M4 5h16v14H4zM2 2v20m20-20v20M4 16l6-7 4 5 2-2 4 5M16 8h.2',
  right: 'M9 5l7 7-7 7',
  left: 'M15 5l-7 7 7 7',
  close: 'M5 5l14 14M19 5 5 19',
  menu: 'M12 2 15 4l3-.1 1 3L22 10v4l-3 3-1 3-3-.1-3 2-3-2-3 .1-1-3L2 14v-4l3-3 1-3 3 .1Z M16 12a4 4 0 1 1-8 0 4 4 0 1 1 8 0',
  grid: 'M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z',
} as const;

export type IconName = keyof typeof ICON_PATHS;

let injected = false;

export function ensureSvgDefs(): void {
  if (injected || document.getElementById('jh-svg-defs')) {
    injected = true;
    return;
  }
  const wrapper = document.createElement('div');
  wrapper.innerHTML = `<svg id="jh-svg-defs" aria-hidden="true" style="position:absolute;width:0;height:0;overflow:hidden"><defs>
<symbol id="fan" viewBox="0 0 48 40"><path d="M1 16Q24 -10 47 16L34 28Q24 17 14 28Z" fill="currentColor" stroke="none"/><path d="M24 37L2 16M24 37L46 16M24 37V9M24 37L14 11M24 37L34 11" fill="none" stroke="currentColor" stroke-width="1.5"/><circle cx="24" cy="36" r="2.5" fill="currentColor"/><path d="M24 32L10 8M24 32L19 4M24 32L29 4M24 32L38 8" stroke="#1c3634" fill="none" stroke-width="1.1"/></symbol>
<symbol id="compare" viewBox="0 0 24 24"><rect x="8" y="4" width="8" height="16" rx="1.3"/><path d="M5 6H2v12h3m14-12h3v12h-3"/></symbol>
<symbol id="one" viewBox="0 0 24 24"><rect x="6" y="3" width="12" height="18" rx="1.5"/><path d="M12 8l1 3 3 1-3 1-1 3-1-3-3-1 3-1Z"/></symbol>
<symbol id="play" viewBox="0 0 24 24"><path d="M7 4L20 12L7 20Z" fill="currentColor" stroke="none"/></symbol>
<symbol id="pause" viewBox="0 0 24 24"><path d="M8 5V19M16 5V19" stroke-width="3"/></symbol>
<symbol id="phone" viewBox="0 0 24 24"><g transform="rotate(20 12 12)"><rect x="6.5" y="3" width="11" height="18" rx="2"/><path d="M11 18h2"/></g><path d="M2 12Q2 6 6 3m16 9q0 6-4 9"/></symbol>
<symbol id="flip" viewBox="0 0 24 24"><rect x="6" y="3" width="12" height="18" rx="1.8"/><path d="M3 9Q-5 17 13 14l-2-2m2 2-2 2M21 15Q29 7 11 10l2-2m-2 2 2 2"/></symbol>
</defs></svg>`;
  if (wrapper.firstElementChild) {
    document.body.prepend(wrapper.firstElementChild);
    injected = true;
  }
}

export function iconSvg(name: IconName): string {
  return `<svg aria-hidden="true" viewBox="0 0 24 24"><path d="${ICON_PATHS[name]}"/></svg>`;
}

export function fanSvg(cls = ''): string {
  return `<svg${cls ? ` class="${cls}"` : ''} aria-hidden="true"><use href="#fan"/></svg>`;
}

export function coinSvg(): string {
  return '<svg class="coin" viewBox="0 0 36 24" aria-hidden="true"><path d="M2 5Q6 20 12 21H24Q31 18 34 5Q18 15 2 5" fill="#bac7cc" stroke="#fcf9e5"/><path d="M9 10Q10 -2 18 2Q25 3 27 10Q19 14 9 10Z" fill="#fffbed" stroke="#d6dcd8"/><path d="M2 5Q18 19 34 5" stroke="white" stroke-width="2"/></svg>';
}

export function esc(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}
