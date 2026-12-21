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
          // Keep the libraries cacheable across game releases. The entry's
          // lazy game import and Pixi's own dynamic imports share a preload
          // helper. Assign it first or the entry would fetch Pixi immediately.
          groups: [
            {
              name: 'runtime',
              test: /vite[\\/]preload-helper\.js$/,
              priority: 60,
            },
            {
              name: 'shell',
              tags: ['$initial'],
              test: /[\\/]node_modules[\\/]/,
              priority: 40,
            },
            { name: 'pixi', test: /[\\/]pixi\.js[\\/]lib[\\/]/ },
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
