/// <reference types="vitest/config" />
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';
import { fileURLToPath, URL } from 'node:url';

// base './' — the app must work from a GitHub Pages subpath (ADR-0001,
// invariant 2). Never absolute-root paths anywhere.
// Embed only the digests. Changing a data file changes the shell bundle and
// its precache revision even when no application source changed.
const lxxDigests: Record<string, string> = {};
for (const dir of ['lxx', 'lxx-morph', 'lxx-syntax']) {
  const root = new URL(`./public/${dir}/`, import.meta.url);
  for (const file of readdirSync(root).sort()) {
    if (!/\.(xml|json)$/.test(file)) continue;
    lxxDigests[`${dir}/${file}`] = createHash('sha256')
      .update(readFileSync(new URL(file, root))).digest('hex').slice(0, 16);
  }
}

export default defineConfig({
  define: { __LXX_DIGESTS__: JSON.stringify(lxxDigests) },
  base: './',
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
  plugins: [
    react(),
    VitePWA({
      // Hand-written worker (injectManifest): install precaches and WAITS —
      // no skipWaiting on install, activation only via a user-tapped
      // SKIP_WAITING message or cold start. See ADR-0001 and src/pwa/pwa.ts.
      strategies: 'injectManifest',
      srcDir: 'src',
      filename: 'sw.ts',
      registerType: 'prompt',
      injectRegister: null,
      includeAssets: ['favicon.svg', 'robots.txt'],
      manifest: {
        name: 'GNT Reader',
        short_name: 'GNT Reader',
        description:
          'Read the Greek New Testament and Hebrew Old Testament with morphology, glosses, and Strong’s — offline-capable.',
        theme_color: '#b90e31',
        background_color: '#f5f7fa',
        display: 'standalone',
        orientation: 'any',
        start_url: './',
        scope: './',
        icons: [
          { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png' },
          {
            src: 'icons/icon-512-maskable.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'maskable',
          },
        ],
      },
      injectManifest: {
        // App shell plus the five lexeme files (ADR-0001 amendment 2026-12-30);
        // all other data is runtime cached, never precached (invariant 4).
        globPatterns: [
          '**/*.{js,css,html,svg,woff,woff2}',
          'icons/*.png',
          'lexicon/strongs-{greek,hebrew}.json',
          'wordstudy/greek-lexicon-v1-{shared,nt,lxx}.json',
          'wordstudy/hebrew-lexicon-v1.json',
          'wordstudy/roots-v1.json',
        ],
        // greek-lexicon-v1-lxx.json is about 2.7 MB; the default limit is 2 MiB.
        maximumFileSizeToCacheInBytes: 4 * 1024 * 1024,
        globIgnores: ['fixtures/**', 'progress/**', 'wordstudy/gnt.json', 'wordstudy/abbott-smith.json', 'lxx/**', 'lxx-morph/**', 'lxx-syntax/**', 'bsb-interlinear/**', 'variants/**'],
      },
      devOptions: {
        enabled: false,
        type: 'module',
      },
    }),
  ],
  build: {
    rollupOptions: {
      output: {
        // The LXX glosses are large data that change on their own schedule. A separate chunk keeps
        // every file under Workbox's 2 MiB precache limit, and an app update does not re-download them.
        manualChunks(id) {
          if (id.includes('/src/io/lxx-glosses/')) return 'lxx-glosses';
          return undefined;
        },
      },
    },
  },
  test: {
    globals: true, // enables Testing Library auto-cleanup between tests
    environment: 'happy-dom',
    setupFiles: ['./src/test/setup.ts'],
    include: ['src/**/*.test.{ts,tsx}', 'tests/**/*.test.{ts,tsx}'],
  },
});
