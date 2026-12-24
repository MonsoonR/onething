import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA, type VitePWAOptions } from 'vite-plugin-pwa';

export const pwaOptions: Partial<VitePWAOptions> = {
  registerType: 'prompt',
  includeAssets: ['logo.svg', 'favicon.svg', 'icons/*.{svg,png}'],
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
    globPatterns: ['**/*.{html,js,css,svg,png,woff2,webmanifest}'],
    // The Chinese font is split into about 100 files; keep the ones a page has used.
    globIgnores: ['**/lxgwwenkai*'],
    runtimeCaching: [{
      urlPattern: /\/assets\/lxgwwenkai[^/]*\.woff2$/,
      handler: 'CacheFirst',
      options: { cacheName: 'chinese-font', expiration: { maxEntries: 120 } },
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

export default defineConfig({
  base: '/',
  build: {
    target: 'esnext',
    emptyOutDir: true,
    // The content security policy allows fonts from this site only, not inline ones.
    assetsInlineLimit: (file) => file.endsWith('.woff2') ? false : undefined,
  },
  plugins: [react(), VitePWA(pwaOptions)],
  ...(apiProxy ? { server: { proxy: apiProxy }, preview: { proxy: apiProxy } } : {}),
});
