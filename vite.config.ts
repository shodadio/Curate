import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';
import fs from 'node:fs';
import path from 'path';
import { execSync } from 'node:child_process';
import {defineConfig, type Plugin, type ResolvedConfig} from 'vite';
import { BUILD_INFO_FILE, commitFromEnv, noteFromEnv } from './lib/buildInfo.ts';
import type { BuildStampInfo } from './lib/buildStamp.ts';

// Keep the full Git SHA when the build host provides it, so it can be compared with main in GitHub.
// A build without Git history is identified separately by a source-snapshot id.
const envCommit = commitFromEnv();
const commit = /^[0-9a-f]{40}$/i.test(envCommit)
  ? envCommit.toLowerCase()
  : (() => {
      try {
        const value = execSync('git rev-parse HEAD', { stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim();
        return /^[0-9a-f]{40}$/i.test(value) ? value.toLowerCase() : '';
      } catch {
        return '';
      }
    })();
const buildId = commit
  ? commit.slice(0, 7)
  : (process.env.SOURCE_BUILD_ID || envCommit).trim().slice(0, 7);

// The repository this bundle came from, so the stamp in Settings names its source as well
// as its version. A GitHub build supplies this; local builds fall back to the project repo.
const repository = process.env.GITHUB_REPOSITORY || 'shodadio/Curate';

// The server cannot read .git and cannot see build args, so the build leaves its identity next
// to the bundle. GET /api/version reads this file.
function writeBuildInfo(info: BuildStampInfo): Plugin {
  let outDir = '';
  return {
    name: 'curator-build-info',
    apply: 'build',
    configResolved(config: ResolvedConfig) {
      outDir = path.resolve(config.root, config.build.outDir);
    },
    closeBundle() {
      if (!outDir) return;
      fs.mkdirSync(outDir, { recursive: true });
      fs.writeFileSync(path.join(outDir, BUILD_INFO_FILE), `${JSON.stringify(info, null, 2)}\n`);
    },
  };
}

export default defineConfig(({ command }) => {
  // A build without either a Git SHA or a source snapshot id cannot be identified after deploy.
  if (command === 'build' && !buildId) {
    console.warn(
      '\n\x1b[1;31m[Curator build] No build identity found.\x1b[0m\n' +
        '  Pass SOURCE_COMMIT=<full-sha>, build from a checkout with .git, or set SOURCE_BUILD_ID.\n'
    );
  }
  const buildInfo: BuildStampInfo = {
    commit,
    buildId,
    builtAt: new Date().toISOString(),
    repo: repository,
    note: noteFromEnv(),
  };
  return {
    define: {
      __BUILD_INFO__: JSON.stringify(buildInfo),
    },
    plugins: [
      react(),
      tailwindcss(),
      writeBuildInfo(buildInfo),
      VitePWA({
        registerType: 'autoUpdate',
        includeAssets: ['favicon.ico', 'apple-touch-icon.png', 'fonts/*.woff2'],
        manifest: {
          id: '/',
          name: 'Curator — Daily Curated Reading Digest',
          short_name: 'Curator',
          description: 'A daily curated reading digest — your personal editor.',
          // Keep the manifest in step with the app's own background and <meta name="theme-color">
          theme_color: '#020617',
          background_color: '#020617',
          display: 'standalone',
          start_url: '/',
          scope: '/',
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
              src: '/maskable-512x512.png',
              sizes: '512x512',
              type: 'image/png',
              purpose: 'maskable',
            },
          ],
        },
        devOptions: {
          enabled: true,
          type: 'module',
        },
        workbox: {
          // The speech worker is 640 KB of runtime almost nobody needs on first load, so it is
          // fetched when a downloaded voice is chosen and cached from then on.
          // Neither neural voice nor the runtime that runs them belongs in the first load: they
          // are fetched when a voice is chosen and cached from then on by runtimeCaching.
          globIgnores: [
            '**/piper.worker-*.js',
            '**/kokoro.worker-*.js',
            '**/piper-*.js',
            '**/ort.min-*.js',
            '**/ort-wasm-*.wasm',
          ],
          // The downloaded-voice runtime comes from two CDNs the speech library hard-codes.
          // Keeping them in a cache is what makes the second reading work with no connection;
          // the voice model itself is stored separately, by the library, once it is downloaded.
          runtimeCaching: [
            {
              urlPattern: /\/assets\/piper\.worker-[^/]+\.js$/,
              handler: 'CacheFirst',
              options: {
                cacheName: 'speech-runtime',
                expiration: { maxEntries: 4, maxAgeSeconds: 60 * 60 * 24 * 365 },
                cacheableResponse: { statuses: [0, 200] },
              },
            },
            {
              urlPattern: /^https:\/\/cdnjs\.cloudflare\.com\/ajax\/libs\/onnxruntime-web\//,
              handler: 'CacheFirst',
              options: {
                cacheName: 'speech-runtime',
                expiration: { maxEntries: 8, maxAgeSeconds: 60 * 60 * 24 * 365 },
                cacheableResponse: { statuses: [0, 200] },
              },
            },
            {
              urlPattern: /^https:\/\/cdn\.jsdelivr\.net\/npm\/@diffusionstudio\/piper-wasm\//,
              handler: 'CacheFirst',
              options: {
                cacheName: 'speech-runtime',
                expiration: { maxEntries: 8, maxAgeSeconds: 60 * 60 * 24 * 365 },
                cacheableResponse: { statuses: [0, 200] },
              },
            },
            {
              // Kokoro's worker arrives only when that voice is chosen, and its runtime is large,
              // so neither belongs in the first load. Once fetched, both are kept.
              urlPattern: /\/assets\/kokoro\.worker-[^/]+\.js$/,
              handler: 'CacheFirst',
              options: {
                cacheName: 'speech-runtime',
                expiration: { maxEntries: 4, maxAgeSeconds: 60 * 60 * 24 * 365 },
                cacheableResponse: { statuses: [0, 200] },
              },
            },
            {
              // The module workers split their speech runtime into its own chunks, which arrive
              // with the voice and are kept for the next reading.
              urlPattern: /\/assets\/(?:piper|ort\.min)-[^/]+\.js$/,
              handler: 'CacheFirst',
              options: {
                cacheName: 'speech-runtime',
                expiration: { maxEntries: 8, maxAgeSeconds: 60 * 60 * 24 * 365 },
                cacheableResponse: { statuses: [0, 200] },
              },
            },
            {
              // The weights are cached by the speech library in the browser's own store; this is
              // only the runtime that runs them.
              urlPattern: /\/assets\/ort-wasm[^/]*\.(?:wasm|mjs)$/,
              handler: 'CacheFirst',
              options: {
                cacheName: 'speech-runtime',
                expiration: { maxEntries: 8, maxAgeSeconds: 60 * 60 * 24 * 365 },
                cacheableResponse: { statuses: [0, 200] },
              },
            },
          ],
        },
      }),
    ],
    resolve: {
      alias: {
        '@': path.resolve(import.meta.dirname, '.'),
      },
    },
    worker: {
      // The neural voices pull in their own runtime chunks, which the default compiled worker
      // format cannot carry, so both workers are served as modules.
      format: 'es',
    },
    server: {
      // HMR is disabled in AI Studio cloud iframe environment to prevent WebSocket closed errors.
      hmr: false,
      allowedHosts: ['thecurator.ai.studio', '.ai.studio', '.run.app', 'localhost', '127.0.0.1'],
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
