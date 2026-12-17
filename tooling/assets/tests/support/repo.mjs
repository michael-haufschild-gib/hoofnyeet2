/**
 * A throwaway repository for the catalog generator: public/ with media built
 * in memory, games/demo/assets.json, and the generator run on it as the CLI.
 */

import { spawnSync } from 'node:child_process';
import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import {
  avifBytes,
  mp3Bytes,
  pngBytes,
  webpBytes,
  woff2Bytes,
} from './media.mjs';

const REPO = join(import.meta.dirname, '..', '..', '..', '..');
const CATALOG = join(REPO, 'tooling', 'assets', 'catalog.mjs');

/** The media of the demo game, by public path. */
export const MEDIA = {
  '/arcade/faces.webp': webpBytes('VP8X', 300, 200),
  '/arcade/wordmark.avif': avifBytes(640, 480),
  '/art/pony.png': pngBytes(60, 30),
  '/audio/farm.mp3': mp3Bytes({ frames: 20, delay: 576, padding: 1000 }),
  '/audio/coin.mp3': mp3Bytes({
    mpeg: 2,
    rate: 22_050,
    channels: 1,
    kbps: 64,
    frames: 8,
    encoder: 'Lavc58.13',
    delay: 576,
    padding: 594,
  }),
  '/fonts/bold.woff2': woff2Bytes(),
  '/fonts/plain.woff2': woff2Bytes(),
};

/** The demo game's assets.json. */
export function demoSource() {
  return {
    images: {
      wordmark: '/arcade/wordmark.avif',
      faces: {
        url: '/arcade/faces.webp',
        grid: { cell: [100, 100], names: ['wail', 'grin', 'shades', 'skull'] },
      },
      pony: {
        url: '/art/pony.png',
        frames: { head: [0, 0, 40, 30], tail: [40, 0, 20, 30] },
      },
    },
    sounds: { farm: '/audio/farm.mp3', coin: { url: '/audio/coin.mp3' } },
    fonts: {
      bold: { url: '/fonts/bold.woff2', family: 'Nunito', weight: '700' },
      plain: { url: '/fonts/plain.woff2', family: 'Nunito' },
    },
    groups: {
      boot: ['bold', 'plain', 'wordmark'],
      farm: ['faces', 'pony', 'farm', 'coin'],
    },
  };
}

/**
 * A repository in a temporary folder, removed after the test: its root,
 * games/demo, and helpers to write files, read the generated ones and run
 * the generator.
 */
export function demoRepo(t) {
  const root = mkdtempSync(join(tmpdir(), 'kiln-catalog-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const game = join(root, 'games', 'demo');
  const put = (path, bytes) => {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), bytes);
  };
  for (const [url, bytes] of Object.entries(MEDIA))
    put(join('public', url), bytes);
  const source = (value) =>
    put('games/demo/assets.json', JSON.stringify(value, null, 2));
  source(demoSource());
  return {
    root,
    game,
    put,
    source,
    generated: (name) => readFileSync(join(game, 'src', name), 'utf8'),
    linkPackages: () =>
      symlinkSync(join(REPO, 'packages'), join(root, 'packages'), 'dir'),
    run: (...args) =>
      spawnSync(process.execPath, [CATALOG, game, ...args], {
        encoding: 'utf8',
      }),
  };
}
