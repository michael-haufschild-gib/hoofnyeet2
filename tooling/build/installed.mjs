import assert from 'node:assert/strict';
import { globSync, lstatSync, readFileSync } from 'node:fs';
import { join, sep } from 'node:path';
import { build, version } from 'vite';
import {
  digest,
  identity,
  pretty,
  targetRules,
} from '../portable/identity.mjs';
import {
  compareText,
  relativeModule,
  repo,
  writeSummary,
} from '../portable/source.mjs';
import { deliverPlayer, verifyPlayer } from './delivery.mjs';
import { desktopHost } from './desktop.mjs';
import { mobileHost } from './mobile.mjs';
import { rendererFiles } from './renderer.mjs';

const roots = [
  'index.html',
  'player.css',
  'installed.css',
  'package.json',
  'tsconfig*.json',
  'pnpm-lock.yaml',
  'pnpm-workspace.yaml',
  'vite.config.ts',
  'assets/lettering/*.woff2',
  'games/fury/{package,tsconfig}.json',
  'games/fury/src/**/*.{ts,tsx,css,json}',
  'packages/*/{package,tsconfig}.json',
  'packages/*/src/**/*.{ts,tsx,css,json}',
  'tooling/{build,vite}/*.{ts,mjs}',
  'tooling/gates/{roots.mjs,manifest.json}',
  'tooling/portable/{identity,source}.mjs',
  'public/**/*',
];

function fingerprint(names) {
  const pairs = names.map((name) => [
    name,
    digest(readFileSync(join(repo, name))),
  ]);
  return { count: pairs.length, digest: digest(pretty(pairs)) };
}

function sources(target) {
  const home = 'apps/' + target + '/';
  const inputs = [
    ...roots,
    home + '{package,tsconfig}.json',
    home + 'src/**/*.{ts,tsx,css}',
  ];
  if (target === 'desktop') inputs.push(home + 'main/*');
  else inputs.push(home + 'capacitor.config.json', home + 'unavailable.html');
  const paths = [];
  for (const name of globSync(inputs, { cwd: repo })) {
    const stat = lstatSync(join(repo, name));
    if (stat.isDirectory()) continue;
    assert.ok(stat.isFile(), 'Unsafe source ' + name);
    paths.push(name.split(sep).join('/'));
  }
  return fingerprint([...new Set(paths)].sort(compareText));
}

function runtimeLibrary(name, target) {
  if (!name.startsWith('node_modules/')) return true;
  const dep = name.split('node_modules/').at(-1);
  if (/^(electron|@electron|steamworks\.js|@rbxts|roblox-ts)(\/|$)/.test(dep))
    return false;
  return (
    !dep.startsWith('@capacitor/') ||
    (target === 'mobile' && /^@capacitor\/(app|core|haptics)\//.test(dep))
  );
}

function checkModule(name, target) {
  assert.ok(
    (name.startsWith('apps/' + target + '/src/') ||
      /^(?:index\.html$|(?:player|installed)\.css$|(?:games\/fury\/src|packages\/[^/]+\/src|node_modules)\/)/.test(
        name,
      )) &&
      runtimeLibrary(name, target),
    'Unexpected renderer import ' + name,
  );
}

function modules(target, output) {
  const names = new Set();
  for (const file of output) {
    if (file.type !== 'chunk') continue;
    for (const id of Object.keys(file.modules)) {
      if (id.startsWith('\0')) continue;
      const name = relativeModule(repo, id.split('?')[0]);
      checkModule(name, target);
      names.add(name);
    }
  }
  for (const name of [
    'apps/' + target + '/src/main.tsx',
    'games/fury/src/index.ts',
    ...(target === 'desktop'
      ? ['apps/desktop/src/view/shaders.ts']
      : ['apps/mobile/src/native.ts']),
  ])
    assert.ok(names.has(name), 'Missing player entry ' + name);
  return fingerprint([...names].sort(compareText));
}

function checkApplication(files, records) {
  const html = files.get('app/player/index.html').toString('utf8');
  const urls = new Set(records.map((item) => item.url));
  assert.match(html, /<script type="module" crossorigin src="\/assets\//);
  for (const [, url] of html.matchAll(/(?:src|href)="([^"]+)"/g))
    assert.ok(urls.has(url), 'Unknown HTML request ' + url);
  assert.equal(
    records.filter((item) => item.type === 'application/wasm').length,
    1,
    'Expected a single physics module',
  );
}

/** Produce or independently reproduce one fully offline application, without touching web dist. */
export async function buildInstalledPlayer(target, config, audit) {
  assert.ok(target === 'mobile' || target === 'desktop', 'Unknown player');
  assert.equal(repo, config.root, 'Build from the workspace root');
  const out = join(repo, 'output');
  assert.equal(config.build.write, false);
  const before = sources(target);
  const game = identity(targetRules([]));
  const { output } = await build({ ...config, logLevel: 'error' });
  const { files, records } = rendererFiles(config.publicDir, output, target);
  checkApplication(files, records);
  const runtime =
    target === 'desktop'
      ? desktopHost(files, records)
      : mobileHost(files, records);
  files.set('app/player.json', Buffer.from(pretty({ target, files: records })));
  const stamp = {
    target,
    ...runtime,
    game,
    inputs: before,
    modules: modules(target, output),
    host: {
      node: process.versions.node,
      vite: version,
      platform: process.platform,
      arch: process.arch,
    },
  };
  assert.deepEqual(
    sources(target),
    before,
    'Source files changed while building. Retry after they settle.',
  );
  if (!audit) deliverPlayer(out, stamp, files);
  verifyPlayer(out, stamp, files);
  writeSummary(
    '%s R%d offline %s for %s at output/%s/app (%d renderer files, %d local modules).',
    audit ? 'Verified' : 'Built',
    game.declared,
    target,
    runtime.electron
      ? 'Electron ' + runtime.electron
      : 'Capacitor ' + runtime.capacitor,
    target,
    records.length,
    stamp.modules.count,
  );
}
