import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';
import {defineConfig} from 'vite';
import {VitePWA} from 'vite-plugin-pwa';

export default defineConfig(() => {
  return {
    plugins: [
      react(),
      tailwindcss(),
      VitePWA({
        registerType: 'autoUpdate',
        injectRegister: false,
        filename: 'sw.js',
        manifestFilename: 'manifest.json',
        includeAssets: [
          'favicon.ico',
          'favicon-32x32.png',
          'apple-touch-icon.png',
          'pwa-192x192.png',
          'pwa-512x512.png',
          'pwa-maskable-512x512.png',
        ],
        manifest: {
          id: '/',
          name: 'CineZick',
          short_name: 'CineZick',
          description:
            'A modern movie and TV streaming discovery platform featuring curated collections, detailed title pages, and instant catalog search.',
          lang: 'en',
          dir: 'ltr',
          theme_color: '#101116',
          background_color: '#101116',
          display: 'standalone',
          display_override: ['standalone', 'minimal-ui'],
          orientation: 'any',
          start_url: '/',
          scope: '/',
          categories: ['entertainment', 'movies'],
          icons: [
            {
              src: '/pwa-192x192.png',
              sizes: '192x192',
              type: 'image/png',
              purpose: 'any',
            },
            {
              src: '/pwa-512x512.png',
              sizes: '512x512',
              type: 'image/png',
              purpose: 'any',
            },
            {
              src: '/pwa-maskable-512x512.png',
              sizes: '512x512',
              type: 'image/png',
              purpose: 'maskable',
            },
          ],
        },
        workbox: {
          globPatterns: ['**/*.{js,css,html,ico,png,svg,woff,woff2}'],
          globIgnores: ['**/assets/aistudio/**'],
          cleanupOutdatedCaches: true,
          clientsClaim: true,
          skipWaiting: true,
          navigateFallback: null,
          runtimeCaching: [
            {
              // Never cache or interfere with ad scripts or third-party video embeds
              urlPattern: ({url}) =>
                url.hostname.includes('burdensome-border.com') ||
                url.hostname.includes('rude-movie.com') ||
                url.hostname.includes('al5sm.com') ||
                url.hostname.includes('quge5.com') ||
                url.hostname.includes('5gvci.com') ||
                url.hostname.includes('bingeapi.st'),
              handler: 'NetworkOnly',
            },
            {
              // Keep TMDB catalog, search, title, and episode API calls live
              urlPattern: ({url}) => url.pathname.startsWith('/api/'),
              handler: 'NetworkOnly',
            },
            {
              // Always prefer fresh HTML for full-page navigations (so ads & updates run cleanly)
              // with automatic fallback to cached page when offline
              urlPattern: ({request}) => request.mode === 'navigate',
              handler: 'NetworkFirst',
              options: {
                cacheName: 'cinezick-pages',
                networkTimeoutSeconds: 4,
                expiration: {
                  maxEntries: 25,
                  maxAgeSeconds: 60 * 60 * 24, // 24 hours
                },
                cacheableResponse: {
                  statuses: [200],
                },
              },
            },
            {
              urlPattern: /^https:\/\/fonts\.googleapis\.com\/.*/i,
              handler: 'CacheFirst',
              options: {
                cacheName: 'google-fonts-cache',
                expiration: {
                  maxEntries: 10,
                  maxAgeSeconds: 60 * 60 * 24 * 365, // 1 year
                },
                cacheableResponse: {
                  statuses: [0, 200],
                },
              },
            },
            {
              urlPattern: /^https:\/\/fonts\.gstatic\.com\/.*/i,
              handler: 'CacheFirst',
              options: {
                cacheName: 'gstatic-fonts-cache',
                expiration: {
                  maxEntries: 10,
                  maxAgeSeconds: 60 * 60 * 24 * 365, // 1 year
                },
                cacheableResponse: {
                  statuses: [0, 200],
                },
              },
            },
          ],
        },
        devOptions: {
          enabled: false,
          type: 'module',
          navigateFallback: undefined,
        },
      }),
      // Copies src/assets into dist/ so root-relative URLs like
      // "/src/assets/images/..." (e.g. generate_image output) still resolve
      // in production builds. Do not remove.
      {
        name: 'copy-unbundled-src-assets',
        apply: 'build',
        closeBundle(error?: Error): void {
          if (error) {
            return;
          }
          const distDir = path.resolve(__dirname, 'dist');
          const srcAssets = path.resolve(__dirname, 'src/assets');
          const distAssets = path.resolve(distDir, 'src/assets');
          if (fs.existsSync(distDir) && fs.existsSync(srcAssets)) {
            fs.cpSync(srcAssets, distAssets, {recursive: true, force: true});
          }
        },
      },
      // Merge Monetag Multitag service worker into the generated dist/sw.js so both
      // Monetag verification/push and CineZick's PWA offline cache work at /sw.js.
      // Wrapped in try/catch so ad blockers failing to load 5gvci.com cannot break PWA SW install.
      {
        name: 'append-monetag-sw',
        apply: 'build',
        closeBundle: {
          order: 'post',
          sequential: true,
          handler(): void {
            const swPath = path.resolve(__dirname, 'dist', 'sw.js');
            if (!fs.existsSync(swPath)) {
              return;
            }
            const current = fs.readFileSync(swPath, 'utf8');
            if (current.includes('12592317')) {
              return;
            }
            const monetagSw = `
self.options = {
    "domain": "5gvci.com",
    "zoneId": 12592317
}
self.lary = ""
try {
importScripts('https://5gvci.com/act/files/service-worker.min.js?r=sw')
} catch (e) {}
`;
            fs.writeFileSync(swPath, `${current.trimEnd()}\n${monetagSw}`, 'utf8');
          },
        },
      },
    ],
    // Pre-bundle pre-installed React hook libraries at boot so lazy discovery
    // with HMR disabled cannot split React across mismatched .vite/deps hashes.
    optimizeDeps: {
      include: ['react', 'react-dom', 'react-dom/client', 'lucide-react'],
    },
    resolve: {
      dedupe: ['react', 'react-dom'],
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
    server: {
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify—file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
