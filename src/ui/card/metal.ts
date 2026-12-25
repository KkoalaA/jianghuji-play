let frameSeq = 0;

export function createFrameMarkup(isGold: boolean): string {
  frameSeq += 1;
  const id = `${isGold ? 'au' : 'ag'}${frameSeq}`;
  const palette = isGold
    ? ['#9a5115', '#ffdd73', '#fff6b5', '#ca7514', '#ffe28a', '#f0a81d', '#fff9d1', '#ad5d10']
    : ['#58687d', '#d2def0', '#ffffff', '#758aa0', '#cff4ff', '#8aa0b7', '#fff', '#69758d'];
  const ink = isGold ? '#66330c' : '#334565';
  const dark = isGold ? '#734317' : '#375467';
  const paper = isGold ? '#fff5d9' : '#f0f7fb';
  const paint = `url(#${id}foil)`;
  const stroke = `url(#${id}line)`;
  const stops = palette
    .map((color, i) => `<stop offset="${Math.round((100 * i) / 7)}%" stop-color="${color}"/>`)
    .join('');
  const corner = isGold
    ? 'M12 125 Q47 115 56 85 C60 69 45 64 41 74 C37 84 54 88 57 71 Q58 57 71 57 C88 54 84 37 74 41 C64 45 69 60 85 56 Q115 47 125 12 M29 29L50 30L30 50Z'
    : 'M10 105L40 75L40 40L75 40L105 10 M18 64L28 54L28 28L54 28L64 18 M48 48L67 49L49 67Z';
  const cloud =
    'M4 42H83C110 42 110 20 98 20C85 20 88 33 96 31 M12 31H53C43 14 70 9 71 22C72 28 62 29 62 24 M67 37C77 36 81 32 81 24C81 -3 36 -4 32 20H0 M24 54H119C136 54 138 38 122 38 M65 64H100';
  const motif = (x: number, y: number, r: number): string =>
    `<g transform="translate(${x} ${y}) scale(${r} 1)"><path d="${cloud}" fill="none" stroke="${ink}" stroke-width="5" opacity=".18" transform="translate(0 2)"/><path d="${cloud}" fill="none" stroke="${paint}" stroke-width="4.5"/></g>`;
  const corners = [
    [0, 0, 1, 1],
    [1000, 0, -1, 1],
    [0, 1500, 1, -1],
    [1000, 1500, -1, -1],
  ]
    .map(
      ([x, y, a, b]) =>
        `<g transform="translate(${x} ${y}) scale(${a} ${b})"><path d="M0 0H148L107 48Q58 61 48 107L0 148Z" fill="${dark}" stroke="${stroke}" stroke-width="6"/><path d="${corner}" fill="none" stroke="${paint}" stroke-width="9" stroke-linejoin="round"/><path d="M16 16L82 16L16 82Z" stroke="${stroke}" stroke-width="3" fill="none"/></g>`,
    )
    .join('');
  const width = isGold ? 32 : 25;

  return `<svg aria-hidden="true" viewBox="0 0 1000 1500" preserveAspectRatio="none" fill="none" xmlns="http://www.w3.org/2000/svg">
  <defs>
    <linearGradient id="${id}foil" x1="0" y1="0" x2="1" y2=".65">${stops}</linearGradient>
    <linearGradient id="${id}line" x1="0" y1="1" x2="1" y2=".36">${stops}</linearGradient>
  </defs>
  <rect x="0" y="0" width="1000" height="1500" stroke="${ink}" stroke-width="${width * 2 + 6}"/>
  <rect x="0" y="0" width="1000" height="1500" stroke="${paint}" stroke-width="${width * 2}"/>
  <rect x="8" y="8" width="984" height="1484" stroke="${dark}" stroke-width="4"/>
  <rect x="${width - 7}" y="${width - 7}" width="${1014 - 2 * width}" height="${1514 - 2 * width}" stroke="${dark}" stroke-width="${isGold ? 7 : 4}"/>
  <rect x="${width - 2}" y="${width - 2}" width="${1004 - 2 * width}" height="${1504 - 2 * width}" stroke="${stroke}" stroke-width="4"/>
  <rect x="35" y="1254" width="930" height="210" fill="${paper}" opacity=".29"/>
  <path d="M23 1255H977" stroke="${ink}" stroke-width="20"/><path d="M23 1254H977" stroke="${paint}" stroke-width="15"/>
  ${motif(48, 1324, 1)}${motif(952, 1324, -1)}
  ${corners}
</svg>`;
}
