#!/usr/bin/env node
/**
 * Fails when a production build still carries a debug handle.
 *
 * DEV and e2e builds put the run on `window.__kiln` (`window.__fury` before
 * the host) so tests and the console can drive it. `vite build` must drop
 * that code, so neither name may appear in any file of the build. Run after
 * `pnpm build`:
 *
 *   node tooling/build/check-dist.mjs [dir]   (default dist)
 */

import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';

const FORBIDDEN = ['__fury', '__kiln'];

/** Every file under `dir`, recursively. */
function filesIn(dir) {
  return readdirSync(dir, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => join(entry.parentPath, entry.name));
}

/** The forbidden names one file contains. */
function namesIn(path) {
  const bytes = readFileSync(path);
  return FORBIDDEN.filter((name) => bytes.includes(name));
}

const dir = process.argv[2] ?? 'dist';
if (!existsSync(join(dir, 'index.html'))) {
  process.stderr.write(
    `[AGENT FIX]: ${dir}/index.html is missing, so there is no build to check. Run pnpm build first.\n`,
  );
  process.exit(1);
}

const files = filesIn(dir);
const hits = files.flatMap((path) =>
  namesIn(path).map((name) => `${relative(dir, path)}: ${name}`),
);
if (hits.length > 0) {
  process.stderr.write(
    `[AGENT FIX]: the production build ships a debug handle:\n${hits.join('\n')}\n` +
      "Keep handle code behind `import.meta.env.DEV || import.meta.env.MODE === 'e2e'`, " +
      'as packages/host/src/debug.ts#exposeKiln and games/fury/src/game.ts#FURY_DEBUG do, so vite build drops it.\n',
  );
  process.exit(1);
}
process.stdout.write(
  `check-dist passed: ${files.length} files in ${dir}, no ${FORBIDDEN.join(' or ')}.\n`,
);
