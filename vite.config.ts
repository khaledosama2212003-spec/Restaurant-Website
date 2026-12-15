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
        devOptions: {
          enabled: true,
        },
        includeAssets: [
          'pwa-192x192.png',
          'pwa-512x512.png',
          'pwa-maskable-512x512.png',
          'apple-touch-icon.png',
          'sw-push.js',
        ],
        manifest: false,
        workbox: {
          cacheId: 'nimr-pwa-v2',
          cleanupOutdatedCaches: true,
          skipWaiting: true,
          clientsClaim: true,
          maximumFileSizeToCacheInBytes: 6 * 1024 * 1024,
          importScripts: ['/sw-push.js'],
          globPatterns: ['**/*.{js,css,html,ico,png,jpg,jpeg,svg,woff2}'],
          globIgnores: ['**/manifest.*'],
          navigateFallbackDenylist: [/^\/api\//, /^\/manifest\.json/i],
          runtimeCaching: [
            {
              urlPattern: ({url}) =>
                url.pathname === '/manifest.json' ||
                url.pathname === '/api/settings/public' ||
                url.pathname.startsWith('/api/branding/') ||
                url.pathname.startsWith('/api/image/') ||
                url.pathname.startsWith('/api/images/') ||
                url.pathname.startsWith('/api/'),
              handler: 'NetworkOnly',
            },
            {
              urlPattern: ({request, url}) =>
                request.destination === 'image' && !url.pathname.startsWith('/api/'),
              handler: 'CacheFirst',
              options: {
                cacheName: 'alnimr-images-v3',
                expiration: {
                  maxEntries: 60,
                  maxAgeSeconds: 60 * 60 * 24 * 30,
                },
              },
            },
            {
              urlPattern: /^https:\/\/fonts\.(?:googleapis|gstatic)\.com\/.*/i,
              handler: 'StaleWhileRevalidate',
              options: {
                cacheName: 'alnimr-fonts-v2',
                expiration: {
                  maxEntries: 15,
                  maxAgeSeconds: 60 * 60 * 24 * 365,
                },
              },
            },
          ],
        },
      }),
      // Copies src/assets into dist/ and strips any static manifest files so
      // /manifest.json is always served dynamically from worker.js / server.ts.
      {
        name: 'copy-unbundled-src-assets',
        apply: 'build',
        closeBundle(error?: Error): void {
          if (error) {
            return;
          }
          const distDir = path.resolve(__dirname, 'dist');
          const outDir = path.resolve(__dirname, 'out');
          const srcAssets = path.resolve(__dirname, 'src/assets');
          const distAssets = path.resolve(distDir, 'src/assets');
          if (fs.existsSync(distDir)) {
            for (const staticManifest of ['manifest.json', 'manifest.webmanifest']) {
              const target = path.resolve(distDir, staticManifest);
              if (fs.existsSync(target)) {
                fs.rmSync(target, {force: true});
              }
            }
          }
          if (fs.existsSync(distDir) && fs.existsSync(srcAssets)) {
            fs.cpSync(srcAssets, distAssets, {recursive: true, force: true});
          }
          if (fs.existsSync(distDir)) {
            fs.rmSync(outDir, {recursive: true, force: true});
            fs.cpSync(distDir, outDir, {recursive: true, force: true});
          }
        },
      },
    ],
    resolve: {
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
