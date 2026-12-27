import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA, type VitePWAOptions } from 'vite-plugin-pwa';

export const pwaOptions: Partial<VitePWAOptions> = {
  registerType: 'prompt',
  includeAssets: ['favicon.svg', 'icons/*.{svg,png}'],
  manifest: {
    name: '一事',
    short_name: '一事',
    description: '支持离线使用和多设备同步的专注学习工具',
    lang: 'zh-CN',
    start_url: '/',
    scope: '/',
    display: 'standalone',
    theme_color: '#ead6d3',
    background_color: '#ead6d3',
    icons: [
      { src: '/icons/icon-192.svg', sizes: '192x192', type: 'image/svg+xml' },
      { src: '/icons/icon-512.svg', sizes: '512x512', type: 'image/svg+xml' },
      { src: '/icons/icon-maskable.svg', sizes: '512x512', type: 'image/svg+xml', purpose: 'maskable' },
    ],
  },
  workbox: {
    cleanupOutdatedCaches: true,
    navigateFallback: 'index.html',
    navigateFallbackDenylist: [/^\/api(?:\/|$)/],
    globPatterns: ['**/*.{html,js,css,svg,png,woff2,mp3,webmanifest}'],
    // Fonts come in many files, about 100 for a Chinese one; keep the ones a page has used.
    globIgnores: ['**/lxgwwenkai*', '**/noto-*.woff2'],
    runtimeCaching: [{
      urlPattern: /\/assets\/(?:lxgwwenkai|noto-)[^/]*\.woff2$/,
      handler: 'CacheFirst',
      options: { cacheName: 'chinese-font', expiration: { maxEntries: 320 } },
    }, {
      urlPattern: /^\/api(?:\/|$)/,
      handler: 'NetworkOnly',
      method: 'GET',
    }],
  },
};

const apiProxy = process.env.KAOYAN_API_ORIGIN
  ? {
      '/api': {
        target: process.env.KAOYAN_API_ORIGIN,
        changeOrigin: true,
      },
    }
  : undefined;

/** Every supported browser reads woff2, so the woff copies would only add weight. */
const woff2Only = {
  name: 'woff2-only',
  enforce: 'pre' as const,
  transform: (code: string, id: string) => id.includes('@fontsource') && id.includes('.css')
    ? code.replace(/, url\([^)]*\.woff\) format\('woff'\)/g, '') : undefined,
};

export default defineConfig(({ mode }) => ({
  base: '/',
  build: {
    target: mode === 'mobile' ? 'chrome105' : 'esnext',
    emptyOutDir: true,
    // The content security policy allows fonts from this site only, not inline ones.
    assetsInlineLimit: (file) => file.endsWith('.woff2') ? false : undefined,
  },
  plugins: [woff2Only, react(), VitePWA({ ...pwaOptions, disable: mode === 'mobile' })],
  ...(apiProxy ? { server: { proxy: apiProxy }, preview: { proxy: apiProxy } } : {}),
}));
