import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

import { versionMedia } from './tooling/vite/media-version';
import { retryImports } from './tooling/vite/retry-imports';
import { wasmAsset } from './tooling/vite/wasm-asset';

export default defineConfig({
  plugins: [
    retryImports(),
    wasmAsset(),
    versionMedia(),
    react(),
    {
      name: 'kiln:reloadable-shell',
      apply: 'build',
      // WebKit reuses failed modulepreloads across a manual reload. These
      // static imports run with the entry anyway. Module tags keep parallel
      // downloads and let a script-free restart request the lost files again.
      transformIndexHtml: {
        order: 'post',
        handler: (html) =>
          html.replace(
            /<link rel="modulepreload" crossorigin href="([^"]+\.js)">/g,
            '<script type="module" crossorigin src="$1"></script>',
          ),
      },
    },
  ],
  // Keep the linked game behind the same dynamic import during development.
  optimizeDeps: { exclude: ['@game/fury'] },
  build: {
    rolldownOptions: {
      output: {
        codeSplitting: {
          // Keep the entry and its recovery screen independent of the title.
          // Assign static dependencies in load order so shared imports never
          // pull Pixi into the title or the session into a preview.
          groups: [
            {
              name: 'runtime',
              test: /vite[\\/]preload-helper\.js$/,
              priority: 60,
            },
            {
              name: 'shell',
              tags: ['$initial'],
              test: /[\\/](?:node_modules|packages)[\\/]/,
              priority: 45,
            },
            {
              name: 'player',
              test: /[\\/](?:apps[\\/]web[\\/]src[\\/]player\.tsx|games[\\/]fury[\\/]src[\\/]index\.ts)$/,
              priority: 35,
            },
            { name: 'pixi', test: /[\\/]pixi\.js[\\/]lib[\\/]/, priority: 30 },
            {
              name: 'renderer',
              test: /[\\/]packages[\\/]render[\\/]src[\\/]index\.ts$/,
              priority: 25,
            },
            // The move list and the earned lesson share their diagrams. Opening
            // the book on the title must never start Pixi or the fight.
            {
              name: 'technique',
              test: /[\\/]games[\\/]fury[\\/]src[\\/](?:content[\\/]footwork|ui[\\/]moves[\\/](?:receipt|pads|use-practice-room))\.tsx?$/,
              priority: 22,
            },
            // The session uses the same combat rules and lines. Keep them out of
            // the screen entry so a retried import cannot reach its rejected URL.
            {
              name: 'combat',
              // Court and the late POWER book share their strike code. A failed
              // static child import cannot be retried during a paid crossing.
              test: /[\\/]games[\\/]fury[\\/]src[\\/](?:game|content[\\/]quips|view[\\/]footwork[\\/](?:scored|aftermath))\.ts$/,
              priority: 21,
            },
            {
              name: 'arena',
              test: /[\\/]games[\\/]fury[\\/]src[\\/]ui[\\/]start[\\/]fight\.tsx$/,
              priority: 20,
            },
            // Rehearsal uses the same Buttercup as play without the arena or physics.
            {
              name: 'pony',
              test: /[\\/]games[\\/]fury[\\/]src[\\/]view[\\/]pony-view\.ts$/,
              priority: 16,
            },
          ],
        },
      },
    },
  },
  server: {
    host: process.env.HOST ?? '127.0.0.1',
    port: process.env.PORT ? Number(process.env.PORT) : undefined,
    allowedHosts: ['.localhost'],
    strictPort: true,
    watch: {
      ignored: [
        '**/output/**',
        '**/logs/**',
        '**/.playwright-cli/**',
        '**/test-results/**',
      ],
    },
  },
  preview: {
    host: process.env.HOST ?? '127.0.0.1',
    port: process.env.PORT ? Number(process.env.PORT) : undefined,
    allowedHosts: ['.localhost'],
    strictPort: true,
  },
});
