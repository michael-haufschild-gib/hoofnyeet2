import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { steamFiles } from '../../../apps/desktop/main/cloud.mjs';
import { localFiles } from '../../../apps/desktop/main/files.mjs';
import { readPlayablesCloud } from '../../../apps/web/src/playables/cloud.ts';
import { FURY_SAVE } from '../../../games/fury/src/save/save.ts';
import { encodeSave } from '../../../packages/core/src/index.ts';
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
    ['--target', 'native'],
    ['--target', 'desktop', '--target', 'web'],
    ['--target=desktop', '--outDir', 'dist'],
    ['--target', 'desktop', '--mode', 'e2e'],
    ['--target', 'desktop', 'other'],
    ['--target=desktop '],
    ['--target=desktop', '--target=desktop'],
    ['--target=mobile', '--outDir', 'dist'],
    ['--target=mobile', '--target', 'desktop'],
    ['--target', 'mobile', '--mode', 'e2e'],
    ['--target', 'web', '--target', 'web'],
    ['--target=web', '--outDir', 'dist-e2e'],
    ['--target', 'web', '--mode', 'e2e'],
    ['--target', 'web', 'other'],
  ])
    assert.throws(() => playerBuild(args), /build:player --target web/);
});

void test('the desktop player replaces one HTML entry in memory before Vite handles imports and cannot write over the web build', () => {
  const html = read('index.html');
  for (const args of [['--target', 'desktop'], ['--target=desktop']]) {
    const config = playerBuild(args);
    assert.equal(config.root, root);
    assert.equal(config.publicDir, join(root, 'public'));
    assert.equal(config.configFile, join(root, 'vite.config.ts'));
    assert.equal(config.envFile, false);
    assert.deepEqual(config.build, {
      outDir: join(root, 'output/desktop/app/player'),
      write: false,
      copyPublicDir: false,
    });
    const { order, handler } = config.plugins[0].transformIndexHtml;
    assert.equal(order, 'pre');
    const desktop = handler(html);
    assert.match(
      desktop,
      /<div id="root"><\/div>\s*<div id="desktop-opening" role="status"/,
    );
    assert.doesNotMatch(
      desktop,
      /boot-start|Saddling up|Reload game|<progress/,
    );
    const boot = /<div id="root">[\s\S]*?(?=\s*<script type="module")/;
    assert.equal(
      desktop.replace(boot, ''),
      html
        .replace('/apps/web/src/main.tsx', '/apps/desktop/src/main.tsx')
        .replace(boot, ''),
    );
    assert.throws(() => handler(html.replace('boot-start', 'gone')), /opening/);
    assert.throws(() => handler(''), /entry/);
    assert.throws(() => handler(html + html), /entry/);
  }
});

void test('the opening volley reuses the local game sprites and never adds another script or a control', () => {
  const config = playerBuild(['--target=desktop']);
  const html = config.plugins[0].transformIndexHtml.handler(read('index.html'));
  const cast = [
    ...html.matchAll(/<image [^>]*href="\/art\/sprites\/(\w+)\.webp"/g),
  ].map((part) => part[1]);
  assert.deepEqual(cast, [
    'sheep',
    'tail',
    'bentLeg',
    'straightLeg',
    'torso',
    'straightLeg',
    'straightLeg',
    'head',
  ]);
  assert.equal(html.match(/<script\b/g)?.length, 1);
  assert.match(html, /src="\/arcade\/wordmark-1088\.webp"/);
  assert.doesNotMatch(html, /\bsrcset=/i);
  assert.doesNotMatch(html, /<a\s|<button\b|tabindex|autofocus|https?:\/\//);
});

void test('the browser opens the workspace entry at the original site root and its display font still resolves inline', () => {
  const page = read('index.html');
  const src = /<script type="module" src="([^"]+)"/.exec(page)?.[1];
  assert.equal(src, '/apps/web/src/main.tsx');
  assert.equal(src, '/' + webEntry(root));
  const css = read('player.css');
  assert.match(
    read('apps/web/src/shell.css'),
    /^@import '\.\.\/\.\.\/\.\.\/player\.css';/,
  );
  assert.match(
    read('apps/desktop/src/main.tsx'),
    /^import '\.\.\/\.\.\/\.\.\/player\.css';/m,
  );
  const font = /url\('([^']+\.woff2)\?inline'\)/.exec(css)?.[1];
  assert.equal(
    join(root, font),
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

void test('a mobile build uses a single packaged entry without browser promotion, debug modes or writes through Vite', () => {
  for (const args of [['--target', 'mobile'], ['--target=mobile']]) {
    const config = playerBuild(args);
    assert.equal(config.root, root);
    assert.equal(config.publicDir, join(root, 'public'));
    assert.equal(config.envFile, false);
    assert.deepEqual(config.build, {
      outDir: join(root, 'output/mobile/app/player'),
      write: false,
      copyPublicDir: false,
    });
    const { order, handler } = config.plugins[0].transformIndexHtml;
    assert.equal(order, 'pre');
    const html = read('index.html');
    const installed = handler(html);
    assert.match(installed, /src="\/apps\/mobile\/src\/main\.tsx"/);
    assert.equal(
      installed,
      html
        .replace('/apps/web/src/main.tsx', '/apps/mobile/src/main.tsx')
        .replace(' Play free.', ''),
    );
    assert.doesNotMatch(installed, /Play free|apps\/(web|desktop)|furyProfile/);
    assert.throws(() => handler(html + html), /entry/);
  }
});

void test('the Android and iOS campaign guards select the current Fury save version', () => {
  const android = read(
    'apps/mobile/android/app/src/main/java/invalid/kiln/fury/offline/FuryProfileStore.java',
  );
  const ios = read('apps/mobile/ios/App/App/FuryProfileStore.swift');
  const game = /^\s*int current\s*=\s*key\.equals\(GAME\)\s*\?\s*(\d+)\s*:/gm;
  const progress = /^\s*case \.progress:\s*return\s+(\d+)\s*$/gm;
  const versions = (source, guard) =>
    Array.from(source.matchAll(guard), (m) => Number(m[1]));
  assert.deepEqual(versions(android, game), [FURY_SAVE.version], 'Android');
  assert.deepEqual(versions(ios, progress), [FURY_SAVE.version], 'iOS');
});

void test('YouTube and desktop persist a campaign encoded by the current Fury schema', async (t) => {
  const { key } = FURY_SAVE;
  const text = encodeSave(FURY_SAVE, FURY_SAVE.fresh());
  const job = { key, text, revision: 1 };
  const saved = { status: 'ok', revision: 1 };
  const campaign = (row) => row.key === key;
  let payload = '';
  const cloud = {
    async loadData() {
      return payload;
    },
    async saveData(data) {
      payload = data;
    },
  };
  const { writer } = await readPlayablesCloud(cloud);
  assert.deepEqual(await writer.commit(job), saved, 'YouTube');
  const { records } = await readPlayablesCloud(cloud);
  assert.deepEqual(records.find(campaign), job);

  const dir = mkdtempSync(join(tmpdir(), 'fury-writer-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const files = localFiles(dir);
  await files.load();
  assert.deepEqual(await files.commit(job), saved, 'desktop');
  await files.close();
  assert.deepEqual((await localFiles(dir).load()).find(campaign), job);

  const account = mkdtempSync(join(tmpdir(), 'fury-steam-writer-'));
  t.after(() => rmSync(account, { recursive: true, force: true }));
  const steam = steamFiles(account);
  await steam.load();
  assert.deepEqual(await steam.commit(job), saved, 'Steam');
  await steam.close();
  const joined = (await steamFiles(account).load()).find(campaign);
  assert.equal(joined.revision, job.revision);
  assert.deepEqual(JSON.parse(joined.text), JSON.parse(text));
});
