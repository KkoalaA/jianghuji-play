import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { defineConfig } from 'vite';
import type { Plugin } from 'vite';
import {
  CACHE_PREFIX,
  buildServiceWorkerSource,
  normalizePrecachePath,
} from './src/pwa/cache-policy.ts';

function collectBuildFiles(rootDir: string, currentDir = rootDir): string[] {
  const results: string[] = [];
  for (const entry of fs.readdirSync(currentDir, { withFileTypes: true })) {
    const full = path.join(currentDir, entry.name);
    if (entry.isDirectory()) {
      results.push(...collectBuildFiles(rootDir, full));
    } else if (entry.isFile()) {
      const rel = path.relative(rootDir, full).replaceAll('\\', '/');
      if (rel === 'sw.js' || rel === '.nojekyll' || rel.endsWith('.map')) continue;
      results.push(rel);
    }
  }
  return results.sort();
}

function jianghuPwaPlugin(): Plugin {
  let outDir = 'dist';
  let root = process.cwd();

  return {
    name: 'jianghu-pwa-precache',
    apply: 'build',
    configResolved(config) {
      root = config.root;
      outDir = config.build.outDir;
    },
    closeBundle() {
      const absOut = path.resolve(root, outDir);
      if (!fs.existsSync(absOut)) return;
      const files = collectBuildFiles(absOut);
      const hash = crypto.createHash('sha256');
      for (const rel of files) {
        hash.update(rel);
        hash.update(fs.readFileSync(path.join(absOut, rel)));
      }
      const cacheName = `${CACHE_PREFIX}${hash.digest('hex').slice(0, 10)}`;
      const isMediaFile = (rel: string): boolean => /\.(png|jpe?g|webp|gif|avif)$/i.test(rel) && !rel.startsWith('icons/');
      const coreFiles = files.filter((rel) => !isMediaFile(rel));
      const mediaFiles = files.filter((rel) => isMediaFile(rel));
      const coreUrls = Array.from(
        new Set(['./', ...coreFiles.map((rel) => normalizePrecachePath(rel))]),
      );
      const mediaUrls = Array.from(
        new Set(mediaFiles.map((rel) => normalizePrecachePath(rel))),
      );
      const swSource = buildServiceWorkerSource(cacheName, coreUrls, mediaUrls);
      fs.writeFileSync(path.join(absOut, 'sw.js'), swSource, 'utf8');
    },
  };
}

export default defineConfig({
  base: './',
  build: {
    target: 'es2022',
  },
  plugins: [jianghuPwaPlugin()],
});
