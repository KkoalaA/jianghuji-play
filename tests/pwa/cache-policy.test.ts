import { describe, expect, it } from 'vitest';
import {
  CACHE_PREFIX,
  buildServiceWorkerSource,
  getOutdatedCacheNames,
  normalizePrecachePath,
} from '../../src/pwa/cache-policy.ts';

describe('PWA cache policy', () => {
  it('normalizes relative asset paths for subpath-safe precaching', () => {
    expect(normalizePrecachePath('index.html')).toBe('./index.html');
    expect(normalizePrecachePath('./assets/demo-chuncha/tang.png')).toBe(
      './assets/demo-chuncha/tang.png',
    );
    expect(normalizePrecachePath('assets\\common\\lake.png')).toBe(
      './assets/common/lake.png',
    );
    expect(normalizePrecachePath('/')).toBe('./');
  });

  it('deletes only outdated jianghu caches and leaves unrelated caches untouched', () => {
    const active = `${CACHE_PREFIX}new1234567`;
    const outdated = getOutdatedCacheNames(
      [active, `${CACHE_PREFIX}old0000001`, 'other-app-v1'],
      active,
    );
    expect(outdated).toEqual([`${CACHE_PREFIX}old0000001`]);
  });

  it('generates a tiered service worker with fast core install and sequential media warmup', () => {
    const sw = buildServiceWorkerSource(
      `${CACHE_PREFIX}abc1234567`,
      ['./', './index.html', './assets/app.js'],
      ['./assets/common/lake.png', './assets/demo-chuncha/river.webp'],
    );
    expect(sw).toContain('jh-cache-abc1234567');
    expect(sw).toContain('CORE_URLS');
    expect(sw).toContain('MEDIA_URLS');
    expect(sw).toContain('cache.addAll(CORE_URLS)');
    expect(sw).toContain('warmMediaSequentially');
    expect(sw).toContain('"./index.html"');
    expect(sw).toContain('"./assets/common/lake.png"');
    expect(sw).toContain('ignoreSearch: true');
    expect(sw).toContain('SKIP_WAITING');
    expect(sw).not.toContain('localStorage');
  });
});
