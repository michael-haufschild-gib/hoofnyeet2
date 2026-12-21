import assert from 'node:assert/strict';
import { globSync, lstatSync, readFileSync } from 'node:fs';
import { join, sep } from 'node:path';
import { build, version } from 'vite';
import { playerReply } from '../../apps/desktop/main/origin.mjs';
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
import { compilePreload } from './preload.mjs';
import { rendererFiles } from './renderer.mjs';

const launcher = 'apps/desktop/main/';
const roots = [
  'index.html',
  'player.css',
  'package.json',
  'tsconfig*.json',
  'pnpm-lock.yaml',
  'pnpm-workspace.yaml',
  'vite.config.ts',
  'assets/lettering/*.woff2',
  'apps/desktop/{package,tsconfig}.json',
  'apps/desktop/main/*',
  'apps/desktop/src/**/*.{ts,tsx,css}',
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

function sources() {
  const paths = [];
  for (const name of globSync(roots, { cwd: repo })) {
    const stat = lstatSync(join(repo, name));
    if (stat.isDirectory()) continue;
    assert.ok(stat.isFile(), 'Unsafe source ' + name);
    paths.push(name.split(sep).join('/'));
  }
  return fingerprint([...new Set(paths)].sort(compareText));
}

function modules(output) {
  const names = new Set();
  for (const file of output) {
    if (file.type !== 'chunk') continue;
    for (const id of Object.keys(file.modules)) {
      if (id.startsWith('\0')) continue;
      const name = relativeModule(repo, id.split('?')[0]);
      assert.ok(
        /^(?:index\.html$|player\.css$|(?:apps\/desktop\/src|games\/fury\/src|packages\/[^/]+\/src|node_modules)\/)/.test(
          name,
        ),
        'Unexpected renderer import ' + name,
      );
      names.add(name);
    }
  }
  for (const name of [
    'apps/desktop/src/main.tsx',
    'games/fury/src/index.ts',
    'apps/desktop/src/view/shaders.ts',
  ])
    assert.ok(names.has(name), 'Missing player entry ' + name);
  return fingerprint([...names].sort(compareText));
}

function launchFiles(files) {
  for (const name of [
    'package.json',
    'index.mjs',
    'origin.mjs',
    'profile.mjs',
    'window.mjs',
    'files.mjs',
  ])
    files.set('app/' + name, readFileSync(join(repo, launcher, name)));
  const preload = readFileSync(join(repo, launcher, 'preload.mjs'), 'utf8');
  files.set('app/preload.cjs', Buffer.from(compilePreload(preload)));
  const manifest = JSON.parse(files.get('app/package.json').toString('utf8'));
  assert.ok(files.has('app/' + manifest.main), 'Missing launcher');
  assert.match(manifest.engines.electron, /^\d+\.\d+\.\d+$/);
  return manifest.engines.electron;
}

function checkApplication(files, records) {
  // Use the production URL validator before writing any renderer bytes.
  playerReply(repo, records);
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
export async function desktopPlayer(config, audit) {
  assert.equal(repo, config.root, 'Build from the workspace root');
  const out = join(repo, 'output');
  assert.equal(config.build.write, false);
  const before = sources();
  const game = identity(targetRules([]));
  const { output } = await build({ ...config, logLevel: 'error' });
  const { files, records } = rendererFiles(config.publicDir, output);
  checkApplication(files, records);
  const target = 'desktop';
  const electron = launchFiles(files);
  files.set('app/player.json', Buffer.from(pretty({ target, files: records })));
  const stamp = {
    target,
    electron,
    game,
    inputs: before,
    modules: modules(output),
    host: {
      node: process.versions.node,
      vite: version,
      platform: process.platform,
      arch: process.arch,
    },
  };
  assert.deepEqual(
    sources(),
    before,
    'Source files changed while building. Retry after they settle.',
  );
  if (!audit) deliverPlayer(out, stamp, files);
  verifyPlayer(out, stamp, files);
  writeSummary(
    '%s R%d offline desktop for Electron %s at output/desktop/app (%d renderer files, %d local modules).',
    audit ? 'Verified' : 'Built',
    game.declared,
    electron,
    records.length,
    stamp.modules.count,
  );
}
