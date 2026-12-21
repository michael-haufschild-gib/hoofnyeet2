import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';
import { furyProfilePlugin } from '../../bench/fury/instrument.mjs';
import { playerBuild } from '../player.mjs';
import { webEntry } from '../../gates/roots.mjs';

const root = join(import.meta.dirname, '..', '..', '..');
const read = (file) => readFileSync(join(root, file), 'utf8');
const { scripts } = JSON.parse(read('package.json'));

void test('the web build uses the root HTML and public tree with one fixed production output', () => {
  assert.equal(scripts.build, 'node tooling/build/player.mjs --target web');
  assert.equal(scripts['build:player'], 'node tooling/build/player.mjs');
  const web = playerBuild(['--target', 'web']);
  assert.deepEqual(web, {
    root,
    configFile: join(root, 'vite.config.ts'),
    publicDir: join(root, 'public'),
    build: { outDir: join(root, 'dist') },
  });
  assert.deepEqual(playerBuild(['--target=web']), web);
});

void test('a player command with a missing, unknown or duplicate target or an output override fails before Vite runs', () => {
  for (const args of [
    [],
    ['web'],
    ['--target'],
    ['--target', 'desktop'],
    ['--target=mobile'],
    ['--target', 'web', '--target', 'web'],
    ['--target=web', '--outDir', 'dist-e2e'],
    ['--target', 'web', '--mode', 'e2e'],
    ['--target', 'web', 'other'],
  ])
    assert.throws(() => playerBuild(args), /build:player --target web/);
});

void test('the browser opens the workspace entry at the original site root and its display font still resolves inline', () => {
  const page = read('index.html');
  const src = /<script type="module" src="([^"]+)"/.exec(page)?.[1];
  assert.equal(src, '/apps/web/src/main.tsx');
  assert.equal(src, '/' + webEntry(root));
  const css = read('apps/web/src/shell.css');
  const font = /url\('([^']+\.woff2)\?inline'\)/.exec(css)?.[1];
  assert.equal(
    join(root, 'apps/web/src', font),
    join(root, 'assets/lettering/lilita-one.woff2'),
  );
  assert.equal(scripts.dev, 'portless hoofnyeet2 vite');
  assert.equal(scripts.preview, 'portless preview.hoofnyeet2 vite preview');
});

void test('the meter marks the same app entry that the production HTML loads', () => {
  const file = webEntry(root);
  const probe = furyProfilePlugin().transform(read(file), join(root, file));
  assert.match(probe?.code, /__furyBench\.mark\("app"\);\nconst element =/);
});

void test('the public listing gives the current SPECIAL range and first POWER level', () => {
  const page = read('index.html');
  const description = /<meta\s+name="description"\s+content="([^"]+)"/.exec(
    page,
  )?.[1];
  assert.match(description, /SPECIAL takes 5–50 kicks\./);
  assert.match(description, /Unlock POWER at level 20\./);
});
