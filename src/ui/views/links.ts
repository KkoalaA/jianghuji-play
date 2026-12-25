import type { CharacterDef, RelationDef, ThemeManifest } from '../../content/types.ts';
import { countMetCharacters, hasCharacter, isRelationUnlocked } from '../../core/collection.ts';
import type { SaveState } from '../../core/types.ts';
import { assetUrl } from '../assets.ts';
import { esc, fanSvg, iconSvg } from '../icons.ts';
import { renderThemeTabs } from './album.ts';

/**
 * Dynamically orders characters around an orbit so connected characters sit adjacent
 * when possible, avoiding hardcoded 6-node indices.
 */
export function computeOrbitOrder(
  characters: readonly CharacterDef[],
  relations: readonly RelationDef[],
): CharacterDef[] {
  const sorted = characters.slice().sort((a, b) => a.order - b.order);
  if (sorted.length <= 2) return sorted;

  const byId = new Map(sorted.map((c) => [c.id, c]));
  const adj = new Map<string, string[]>();
  for (const c of sorted) adj.set(c.id, []);
  for (const rel of relations.slice().sort((a, b) => a.order - b.order)) {
    const [a, b] = rel.members;
    if (byId.has(a) && byId.has(b)) {
      if (!adj.get(a)!.includes(b)) adj.get(a)!.push(b);
      if (!adj.get(b)!.includes(a)) adj.get(b)!.push(a);
    }
  }

  const visited = new Set<string>();
  const result: CharacterDef[] = [];

  for (const start of sorted) {
    if (visited.has(start.id)) continue;
    let currentId: string | undefined = start.id;
    while (currentId && !visited.has(currentId)) {
      visited.add(currentId);
      result.push(byId.get(currentId)!);
      const cur: string = currentId;
      const next: string | undefined = (adj.get(cur) ?? []).find((n) => !visited.has(n));
      currentId = next;
    }
  }

  return result;
}

function renderPortrait(character: CharacterDef): string {
  const art =
    character.arts.find((a) => a.id === character.defaultArtId) ?? character.arts[0];
  const [fx, fy] = art.portraitFocus;
  return `<span class="portrait" style="--x:${fx}%;--y:${fy}%"><img src="${esc(assetUrl(art.image))}" alt="" draggable="false"></span>`;
}

export function renderLinksView(
  themes: readonly ThemeManifest[],
  theme: ThemeManifest,
  state: SaveState,
  selectedRelationId: string | null,
): { html: string; activeRelationId: string | null } {
  const metCount = countMetCharacters(state, theme);
  if (metCount === 0) {
    return {
      html: `<div class="emptylinks">
        ${renderThemeTabs(themes, theme.id)}
        ${fanSvg()}
        <h2 class="orn">江湖初见</h2>
        <p>等你遇见第一位朋友。</p>
        <button type="button" data-act="nav:0" class="secondary">去江湖走走</button>
      </div>`,
      activeRelationId: null,
    };
  }

  const relations = theme.relations.slice().sort((a, b) => a.order - b.order);
  const unlocked = relations.filter((r) => isRelationUnlocked(state, r));
  const activeRel =
    unlocked.find((r) => r.id === selectedRelationId) ?? unlocked[0] ?? null;

  const charById = new Map(theme.characters.map((c) => [c.id, c]));
  const storyHtml = activeRel
    ? (() => {
        const [idA, idB] = activeRel.members;
        const charA = charById.get(idA)!;
        const charB = charById.get(idB)!;
        const navArrows = unlocked.length > 1;
        return `<div class="story" aria-live="polite"><div class="words">
          <div class="storyheading">
            ${navArrows ? `<button type="button" data-act="move:-1" class="switch" aria-label="上一段">${iconSvg('left')}</button>` : ''}
            <h2 class="orn">${esc(activeRel.encounterTitle)}</h2>
            ${navArrows ? `<button type="button" data-act="move:1" class="switch" aria-label="下一段">${iconSvg('right')}</button>` : ''}
          </div>
          <div class="speech">
            <button type="button" data-act="read:${esc(theme.id)}:${esc(charA.id)}">${esc(charA.name)}${iconSvg('right')}</button>
            <p>${esc(activeRel.lines[0])}</p>
          </div>
          <div class="speech">
            <button type="button" data-act="read:${esc(theme.id)}:${esc(charB.id)}">${esc(charB.name)}${iconSvg('right')}</button>
            <p>${esc(activeRel.lines[1])}</p>
          </div>
        </div></div>`;
      })()
    : `<div class="story" aria-live="polite">
        <p>相识的两人都入册，就能听他们叙旧。</p>
        <button type="button" data-act="nav:0" class="secondary">再去逛逛</button>
      </div>`;

  // For larger themes (>8 characters), use a scrollable list instead of crowding a circle.
  if (theme.characters.length > 8) {
    const listHtml = relations
      .map((rel) => {
        const open = isRelationUnlocked(state, rel);
        if (!open) {
          return `<div class="rel-row"><span>待结缘</span><span>未解锁</span></div>`;
        }
        const a = charById.get(rel.members[0])!;
        const b = charById.get(rel.members[1])!;
        return `<button type="button" class="rel-row" data-act="bond:${esc(rel.id)}" aria-pressed="${String(rel.id === activeRel?.id)}">
          <span>${esc(a.name)} · ${esc(b.name)}</span>
          <span>${esc(rel.label)}</span>
        </button>`;
      })
      .join('');

    return {
      html: `<section class="social">
        ${renderThemeTabs(themes, theme.id)}
        <div class="rel-list">${listHtml}</div>
        ${storyHtml}
      </section>`,
      activeRelationId: activeRel?.id ?? null,
    };
  }

  const ordered = computeOrbitOrder(theme.characters, relations);
  const n = ordered.length;
  const cx = 180;
  const cy = 187;
  const radius = 140;
  const nodeIndex = new Map<string, number>();
  const nodeAngle = new Map<string, number>();
  const nodePos = new Map<string, [number, number]>();
  const nodeCoords = ordered.map((ch, i) => {
    const theta = (i * 2 * Math.PI) / n - Math.PI / 2;
    const pt: [number, number] = [
      cx + Math.cos(theta) * radius,
      cy + Math.sin(theta) * radius,
    ];
    nodeIndex.set(ch.id, i);
    nodeAngle.set(ch.id, theta);
    nodePos.set(ch.id, pt);
    return { ch, pt };
  });

  const toStyle = ([x, y]: [number, number]): string =>
    `left:${((x / 360) * 100).toFixed(2)}%;top:${((y / 374) * 100).toFixed(2)}%`;

  let wires = '';
  let knots = '';
  for (const rel of relations) {
    const [a, b] = rel.members;
    const p1 = nodePos.get(a);
    const p2 = nodePos.get(b);
    const i1 = nodeIndex.get(a);
    const i2 = nodeIndex.get(b);
    if (!p1 || !p2 || i1 === undefined || i2 === undefined) continue;

    const open = isRelationUnlocked(state, rel);
    const isLit = rel.id === activeRel?.id;
    const stepDiff = (i2 - i1 + n) % n;
    const isAdjacent = n >= 3 && (stepDiff === 1 || stepDiff === n - 1);

    let d: string;
    let mid: [number, number];
    if (isAdjacent) {
      const startPt = stepDiff === 1 ? p1 : p2;
      const endPt = stepDiff === 1 ? p2 : p1;
      const baseAngle = nodeAngle.get(stepDiff === 1 ? a : b)!;
      const midAngle = baseAngle + Math.PI / n;
      d = `M${startPt[0].toFixed(1)},${startPt[1].toFixed(1)} A${radius} ${radius} 0 0 1 ${endPt[0].toFixed(1)},${endPt[1].toFixed(1)}`;
      mid = [cx + Math.cos(midAngle) * radius, cy + Math.sin(midAngle) * radius];
    } else {
      // Soft curved chord for non-adjacent edges or 2-node themes.
      const mx = (p1[0] + p2[0]) / 2;
      const my = (p1[1] + p2[1]) / 2;
      const qx = mx * 0.65 + cx * 0.35;
      const qy = my * 0.65 + cy * 0.35;
      d = `M${p1[0].toFixed(1)},${p1[1].toFixed(1)} Q${qx.toFixed(1)},${qy.toFixed(1)} ${p2[0].toFixed(1)},${p2[1].toFixed(1)}`;
      mid = [0.25 * p1[0] + 0.5 * qx + 0.25 * p2[0], 0.25 * p1[1] + 0.5 * qy + 0.25 * p2[1]];
    }

    wires += `<path d="${d}" class="${open ? (isLit ? 'woven lit' : 'woven') : ''}"/>`;
    if (open) {
      knots += `<button type="button" class="knot" data-act="bond:${esc(rel.id)}" style="${toStyle(mid)}" aria-pressed="${String(isLit)}" aria-label="${esc(rel.label)}"><i></i></button>`;
    }
  }

  const nodes = nodeCoords
    .map(({ ch, pt }) => {
      const known = hasCharacter(state, ch.id);
      const paired = Boolean(activeRel && activeRel.members.includes(ch.id));
      if (!known) {
        return `<span class="node unknown" style="${toStyle(pt)}"><span class="portrait">${fanSvg()}</span></span>`;
      }
      return `<button type="button" class="node${paired ? ' paired' : ''}" data-act="person:${esc(ch.id)}" style="${toStyle(pt)}" aria-label="${esc(ch.name)}">${renderPortrait(ch)}<span>${esc(ch.name)}</span></button>`;
    })
    .join('');

  const heart = activeRel
    ? `${fanSvg()}<strong>${esc(activeRel.label)}</strong><small>${unlocked.length} / ${relations.length} 段缘分</small>`
    : `${fanSvg()}<strong>待相逢</strong><small>0 / ${relations.length} 段缘分</small>`;

  return {
    html: `<section class="social">
      ${renderThemeTabs(themes, theme.id)}
      <div class="orbit-slot">
        <div class="orbit">
          <svg class="threads" viewBox="0 0 360 374">
            <circle cx="${cx}" cy="${cy}" r="${radius - 10}"/>
            <circle cx="${cx}" cy="${cy}" r="${radius + 10}"/>
            ${wires}
          </svg>
          ${knots}
          ${nodes}
          <div class="heart">${heart}</div>
        </div>
      </div>
      ${storyHtml}
    </section>`,
    activeRelationId: activeRel?.id ?? null,
  };
}
