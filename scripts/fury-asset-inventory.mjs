#!/usr/bin/env node
/**
 * Writes games/fury/tests/fixtures/fury-assets.json, the media Fury may request.
 * `requested` is every media path chromium fetched from an e2e build while
 * showing the title, the rap sheet and a run, then loading every world, sound
 * and track through `window.__kiln.preloadAll()`. `files` is everything under
 * public/{art,arcade,audio,fonts}. fury-smoke.spec.ts fails on a media request
 * in neither list.
 *
 *   node scripts/fury-asset-inventory.mjs          rewrite the fixture
 *   node scripts/fury-asset-inventory.mjs --check  exit 1 when it is stale
 */

import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';
import { format } from 'oxfmt';
import { build, preview } from 'vite';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const target = join(
  root,
  'games',
  'fury',
  'tests',
  'fixtures',
  'fury-assets.json',
);
const outDir = join(root, 'output', 'fury-inventory');
const MEDIA = ['art', 'arcade', 'audio', 'fonts'];
const MEDIA_PATH = /^\/(?:art|arcade|audio|fonts)\//;

/** Orders paths by UTF-16 code units, which no locale changes. */
function byCodeUnit(a, b) {
  if (a === b) return 0;
  return a < b ? -1 : 1;
}

/** Every file under one public folder, as the path a page would request. */
function listFiles(folder) {
  return readdirSync(join(root, 'public', folder), {
    recursive: true,
    withFileTypes: true,
  })
    .filter((entry) => entry.isFile())
    .map((entry) => {
      const local = relative(
        join(root, 'public'),
        join(entry.parentPath, entry.name),
      );
      return '/' + local.split(sep).join('/');
    });
}

/** Media paths requested while the page walks the title, a run and the preload. */
async function requestLog(url) {
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({
      viewport: { width: 1280, height: 720 },
    });
    const origin = new URL(url).origin;
    const seen = new Set();
    page.on('request', (request) => {
      const at = new URL(request.url());
      if (at.origin === origin && MEDIA_PATH.test(at.pathname))
        seen.add(at.pathname);
    });
    // A live second frame evicts distant stops while the inventory loads
    // them. A held run streams its opening cast before the first frame.
    await page.addInitScript(() => {
      window.__kilnBoot = { hold: true };
    });
    await page.goto(url);
    await page.getByRole('button', { name: /^Rap sheet/ }).click();
    await page.getByRole('button', { name: 'Back' }).click();
    await page.getByRole('button', { name: 'Start kicking' }).click();
    await page.getByRole('button', { name: 'From start', exact: true }).click();
    await page
      .getByRole('dialog', { name: 'Controls' })
      .getByRole('button', { name: 'Play', exact: true })
      .click();
    await page.waitForFunction(
      () =>
        typeof window.__kiln?.preloadAll === 'function' &&
        window.__kiln.run.status.get().kind === 'running',
    );
    await page.evaluate(async () => {
      await window.__kiln.assetsIdle();
      await window.__kiln.preloadAll();
      await window.__kiln.assetsIdle();
    });
    return seen;
  } finally {
    await browser.close();
  }
}

/** Builds and serves the e2e build, then logs what the page requests. */
async function inventory() {
  const configFile = join(root, 'vite.config.ts');
  await build({
    root,
    configFile,
    mode: 'e2e',
    logLevel: 'warn',
    build: { outDir, emptyOutDir: true },
  });
  const server = await preview({
    root,
    configFile,
    logLevel: 'warn',
    build: { outDir },
    preview: { host: '127.0.0.1', port: 0, strictPort: true },
  });
  try {
    const url = server.resolvedUrls?.local[0];
    if (!url) throw new Error('vite preview reported no local URL');
    return {
      requested: [...(await requestLog(url))].sort(byCodeUnit),
      files: MEDIA.flatMap(listFiles).sort(byCodeUnit),
    };
  } finally {
    await server.close();
  }
}

const found = await inventory();
const files = new Set(found.files);
const missing = found.requested.filter((path) => !files.has(path));
if (missing.length > 0) {
  process.stderr.write(
    `[AGENT FIX]: Fury requested media that public/ does not hold:\n${missing.join('\n')}\nFix the path in the code that loads it.\n`,
  );
  process.exit(1);
}
const rc = JSON.parse(readFileSync(join(root, '.oxfmtrc.json'), 'utf8'));
const text = await format(target, JSON.stringify(found) + '\n', {
  singleQuote: rc.singleQuote,
  printWidth: rc.printWidth,
});
if (text.errors.length > 0) throw new Error(text.errors[0].message);
if (process.argv.includes('--check')) {
  const stale = readFileSync(target, 'utf8') !== text.code;
  process.stdout.write(
    stale
      ? '[AGENT FIX]: games/fury/tests/fixtures/fury-assets.json is stale; run node scripts/fury-asset-inventory.mjs and commit it.\n'
      : 'fury-assets.json is current.\n',
  );
  process.exit(stale ? 1 : 0);
}
writeFileSync(target, text.code);
process.stdout.write(
  `fury-assets.json: ${found.requested.length} requested, ${found.files.length} files.\n`,
);
