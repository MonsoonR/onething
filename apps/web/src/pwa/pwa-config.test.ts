import { describe, expect, it } from 'vitest';

import { pwaOptions } from '../../vite.config';

describe('production PWA policy', () => {
  it('defines an installable Chinese standalone manifest', () => {
    expect(pwaOptions.includeAssets).toContain('favicon.svg');
    expect(pwaOptions.manifest).toMatchObject({
      name: '一事',
      short_name: '一事',
      lang: 'zh-CN',
      start_url: '/',
      scope: '/',
      display: 'standalone',
    });
    const manifest = pwaOptions.manifest && pwaOptions.manifest;
    expect(manifest && manifest.icons).toEqual(expect.arrayContaining([
      expect.objectContaining({ sizes: '192x192' }),
      expect.objectContaining({ sizes: '512x512' }),
      expect.objectContaining({ purpose: 'maskable' }),
    ]));
  });

  it('prompts for updates and explicitly keeps every API request network-only', () => {
    expect(pwaOptions.registerType).toBe('prompt');
    const runtimeCaching = pwaOptions.workbox?.runtimeCaching ?? [];
    const apiRule = runtimeCaching.find((rule) =>
      rule.urlPattern instanceof RegExp && rule.urlPattern.test('/api/auth/me'),
    );
    expect(apiRule?.handler).toBe('NetworkOnly');
    expect(
      apiRule?.urlPattern instanceof RegExp &&
      apiRule.urlPattern.test('/api/export'),
    ).toBe(true);
    expect(
      pwaOptions.workbox?.navigateFallbackDenylist?.some((pattern) =>
        pattern.test('/api/export')),
    ).toBe(true);
  });

  it('keeps the recorded sounds for use offline', () => {
    expect(pwaOptions.workbox?.globPatterns?.[0]).toContain('mp3');
  });

  it('keeps used parts of the chosen fonts without precaching all of them', () => {
    const rule = pwaOptions.workbox?.runtimeCaching?.find((value) =>
      value.urlPattern instanceof RegExp &&
      value.urlPattern.test('https://example.test/assets/lxgwwenkaigbscreen-subset-4-abc.woff2'));
    expect(rule?.handler).toBe('CacheFirst');
    expect(rule?.urlPattern instanceof RegExp && rule.urlPattern.test('/api/export')).toBe(false);
    expect(pwaOptions.workbox?.globIgnores).toEqual(['**/lxgwwenkai*', '**/noto-*.woff2', '**/tiktok-*.woff2']);
    for (const file of ['noto-serif-sc-4-500-normal-abc', 'tiktok-sans-latin-wdth-normal-abc'])
      expect(rule?.urlPattern instanceof RegExp && rule.urlPattern.test(`/assets/${file}.woff2`)).toBe(true);
  });
});
