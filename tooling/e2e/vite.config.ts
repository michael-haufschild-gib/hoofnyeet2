import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';

/**
 * The harness half of the e2e build: tooling/e2e/harness.html and the
 * package fixtures it mounts, built into the folder that already holds the
 * game's e2e build (vite.config.ts in --mode e2e), which it leaves in place
 * along with the public/ files that build already copied.
 * playwright.config.ts runs both builds, then serves the folder. Production
 * builds never include it.
 */
export default defineConfig({
  publicDir: false,
  build: {
    emptyOutDir: false,
    rolldownOptions: {
      input: {
        harness: fileURLToPath(new URL('./harness.html', import.meta.url)),
      },
    },
  },
});
