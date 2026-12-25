import demoChunchaJson from './demo-chuncha/manifest.json';
import type { SaveSpace, ThemeManifest } from './types.ts';

const demoChuncha = demoChunchaJson as ThemeManifest;

export const DEMO_THEMES: readonly ThemeManifest[] = [demoChuncha];
export const MAIN_THEMES: readonly ThemeManifest[] = [];
export const ALL_THEMES: readonly ThemeManifest[] = [...DEMO_THEMES, ...MAIN_THEMES];

export function getThemesBySpace(space: SaveSpace): readonly ThemeManifest[] {
  return space === 'demo' ? DEMO_THEMES : MAIN_THEMES;
}

export function getThemeById(
  themes: readonly ThemeManifest[],
  themeId: string,
): ThemeManifest | undefined {
  return themes.find((t) => t.id === themeId);
}
