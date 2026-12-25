import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { ThemeManifest } from '../src/content/types.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');
const CONTENT_DIR = path.join(ROOT, 'src', 'content');
const PUBLIC_DIR = path.join(ROOT, 'public');

const VALID_SPACES = new Set(['demo', 'main']);
const VALID_PACK_KINDS = new Set(['standard', 'bond', 'unseen', 'guaranteed_foil']);

interface ValidationIssue {
  code: string;
  scope: string;
}

function findManifestFiles(dir: string): string[] {
  const results: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...findManifestFiles(full));
    } else if (entry.isFile() && entry.name === 'manifest.json') {
      results.push(full);
    }
  }
  return results;
}

function checkAssetExists(
  relPath: string,
  scope: string,
  issues: ValidationIssue[],
  seenAssets: Set<string>,
): void {
  if (!relPath || relPath.startsWith('/') || relPath.includes('..')) {
    issues.push({ code: 'INVALID_ASSET_PATH', scope });
    return;
  }
  const full = path.join(PUBLIC_DIR, relPath);
  if (!fs.existsSync(full) || !fs.statSync(full).isFile() || fs.statSync(full).size <= 0) {
    issues.push({ code: 'MISSING_OR_EMPTY_ASSET', scope });
    return;
  }
  seenAssets.add(relPath);
}

function validate(): void {
  const files = findManifestFiles(CONTENT_DIR);
  const issues: ValidationIssue[] = [];
  const themeIds = new Set<string>();
  const charIdsBySpace: Record<string, Set<string>> = {
    demo: new Set(),
    main: new Set(),
  };
  const seenAssets = new Set<string>();

  let demoThemes = 0;
  let mainThemes = 0;
  let totalChars = 0;
  let totalArts = 0;
  let totalRelations = 0;
  let totalScenes = 0;
  let totalPacks = 0;

  for (const file of files) {
    const relFile = path.relative(ROOT, file).replaceAll('\\', '/');
    let raw: unknown;
    try {
      raw = JSON.parse(fs.readFileSync(file, 'utf8'));
    } catch {
      issues.push({ code: 'INVALID_JSON', scope: relFile });
      continue;
    }

    const theme = raw as ThemeManifest;
    const tScope = theme?.id ? `theme:${theme.id}` : relFile;

    if (!theme || typeof theme.id !== 'string' || !theme.id) {
      issues.push({ code: 'MISSING_THEME_ID', scope: tScope });
      continue;
    }
    if (themeIds.has(theme.id)) {
      issues.push({ code: 'DUPLICATE_THEME_ID', scope: tScope });
    }
    themeIds.add(theme.id);

    if (!VALID_SPACES.has(theme.space)) {
      issues.push({ code: 'INVALID_SPACE', scope: tScope });
      continue;
    }
    if (theme.space === 'demo') demoThemes += 1;
    else mainThemes += 1;

    if (!Array.isArray(theme.characters) || theme.characters.length === 0) {
      issues.push({ code: 'EMPTY_CHARACTERS', scope: tScope });
      continue;
    }

    const localCharIds = new Set<string>();
    const spaceCharIds = charIdsBySpace[theme.space];

    for (const [ci, ch] of theme.characters.entries()) {
      const cScope = `${tScope}/char[${ci}]`;
      totalChars += 1;
      if (!ch.id || typeof ch.id !== 'string') {
        issues.push({ code: 'MISSING_CHAR_ID', scope: cScope });
        continue;
      }
      if (localCharIds.has(ch.id) || spaceCharIds.has(ch.id)) {
        issues.push({ code: 'DUPLICATE_CHAR_ID', scope: cScope });
      }
      localCharIds.add(ch.id);
      spaceCharIds.add(ch.id);

      if (!Array.isArray(ch.arts) || ch.arts.length === 0) {
        issues.push({ code: 'EMPTY_ARTS', scope: cScope });
      } else {
        const artIds = new Set<string>();
        for (const [ai, art] of ch.arts.entries()) {
          const aScope = `${cScope}/art[${ai}]`;
          totalArts += 1;
          if (!art.id || artIds.has(art.id)) {
            issues.push({ code: 'INVALID_OR_DUP_ART_ID', scope: aScope });
          }
          artIds.add(art.id);
          const [fx, fy] = art.portraitFocus ?? [-1, -1];
          if (fx < 0 || fx > 100 || fy < 0 || fy > 100) {
            issues.push({ code: 'INVALID_PORTRAIT_FOCUS', scope: aScope });
          }
          checkAssetExists(art.image, aScope, issues, seenAssets);
        }
        if (!artIds.has(ch.defaultArtId)) {
          issues.push({ code: 'MISSING_DEFAULT_ART', scope: cScope });
        }
      }

      if (!Array.isArray(ch.chapters) || ch.chapters.length === 0) {
        issues.push({ code: 'EMPTY_CHAPTERS', scope: cScope });
      }
      if (!Array.isArray(ch.dupLines) || ch.dupLines.length === 0) {
        issues.push({ code: 'EMPTY_DUP_LINES', scope: cScope });
      }
    }

    const relIds = new Set<string>();
    const adjacency = new Map<string, Set<string>>();
    for (const [ri, rel] of (theme.relations ?? []).entries()) {
      const rScope = `${tScope}/rel[${ri}]`;
      totalRelations += 1;
      if (!rel.id || relIds.has(rel.id)) {
        issues.push({ code: 'INVALID_OR_DUP_REL_ID', scope: rScope });
      }
      relIds.add(rel.id);
      if (!Array.isArray(rel.members) || rel.members.length !== 2) {
        issues.push({ code: 'INVALID_REL_MEMBERS', scope: rScope });
        continue;
      }
      const [a, b] = rel.members;
      if (a === b || !localCharIds.has(a) || !localCharIds.has(b)) {
        issues.push({ code: 'DANGLING_OR_SELF_REL_REF', scope: rScope });
        continue;
      }
      if (!adjacency.has(a)) adjacency.set(a, new Set());
      if (!adjacency.has(b)) adjacency.set(b, new Set());
      adjacency.get(a)!.add(b);
      adjacency.get(b)!.add(a);
    }

    const sceneIds = new Set<string>();
    for (const [si, scene] of (theme.scenes ?? []).entries()) {
      const sScope = `${tScope}/scene[${si}]`;
      totalScenes += 1;
      if (!scene.id || sceneIds.has(scene.id)) {
        issues.push({ code: 'INVALID_OR_DUP_SCENE_ID', scope: sScope });
      }
      sceneIds.add(scene.id);
      const uniqueMembers = new Set(scene.members ?? []);
      if (uniqueMembers.size < 2) {
        issues.push({ code: 'SCENE_NEEDS_TWO_MEMBERS', scope: sScope });
      }
      for (const m of uniqueMembers) {
        if (!localCharIds.has(m)) {
          issues.push({ code: 'DANGLING_SCENE_MEMBER', scope: sScope });
        }
      }
      checkAssetExists(scene.image, sScope, issues, seenAssets);
    }

    const packIds = new Set<string>();
    for (const [pi, pack] of (theme.packs ?? []).entries()) {
      const pScope = `${tScope}/pack[${pi}]`;
      totalPacks += 1;
      if (!pack.id || packIds.has(pack.id)) {
        issues.push({ code: 'INVALID_OR_DUP_PACK_ID', scope: pScope });
      }
      packIds.add(pack.id);
      if (!VALID_PACK_KINDS.has(pack.kind)) {
        issues.push({ code: 'INVALID_PACK_KIND', scope: pScope });
      }
      if (typeof pack.price !== 'number' || !Number.isFinite(pack.price) || pack.price <= 0) {
        issues.push({ code: 'INVALID_PACK_PRICE', scope: pScope });
      }
      if (
        !Number.isInteger(pack.cardsPerPack) ||
        pack.cardsPerPack < 1 ||
        pack.cardsPerPack > theme.characters.length
      ) {
        issues.push({ code: 'UNSOLVABLE_PACK_SIZE', scope: pScope });
      }
      if (
        !Array.isArray(pack.allowedCounts) ||
        pack.allowedCounts.length === 0 ||
        pack.allowedCounts.some((c) => !Number.isInteger(c) || c < 1)
      ) {
        issues.push({ code: 'INVALID_ALLOWED_COUNTS', scope: pScope });
      }
      if (pack.kind === 'bond') {
        if ((theme.relations ?? []).length === 0) {
          issues.push({ code: 'BOND_PACK_NO_RELATIONS', scope: pScope });
        } else if (pack.cardsPerPack >= 3) {
          const hasThirdNeighbor = (theme.relations ?? []).some((rel) => {
            const [a, b] = rel.members;
            return (
              [...(adjacency.get(a) ?? [])].some((x) => x !== b) ||
              [...(adjacency.get(b) ?? [])].some((x) => x !== a)
            );
          });
          if (!hasThirdNeighbor) {
            issues.push({ code: 'BOND_PACK_NO_TRIPLE_PATH', scope: pScope });
          }
        }
      }
      checkAssetExists(pack.cover, pScope, issues, seenAssets);
    }
  }

  if (issues.length > 0) {
    console.error(`Content validation FAILED with ${issues.length} issue(s):`);
    for (const issue of issues) {
      console.error(`  - [${issue.code}] ${issue.scope}`);
    }
    process.exit(1);
  }

  console.log(
    `Validated ${files.length} theme(s) [demo: ${demoThemes}, main: ${mainThemes}]: ` +
      `${totalChars} characters, ${totalArts} arts, ${totalRelations} relations, ` +
      `${totalScenes} scenes, ${totalPacks} packs, ${seenAssets.size} assets — ALL PASSED.`,
  );
}

validate();
