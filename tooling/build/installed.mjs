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
import { LAUNCHER_ART } from './launcher.mjs';
import { desktopHost } from './desktop.mjs';
import { mobileHost } from './mobile.mjs';
import { checkApplication, rendererFiles } from './renderer.mjs';
import { playablesBundle } from './playables.mjs';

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

/** The release review checks the same ordered files as the builder before and after packaging. */
export function installedPlayerInputs(target) {
  const home = target === 'youtube' ? 'apps/web/' : 'apps/' + target + '/';
  const inputs = [
    ...roots,
    home + '{package,tsconfig}.json',
    home + 'src/**/*.{ts,tsx,css}',
  ];
  if (target === 'desktop') inputs.push(home + 'main/*', LAUNCHER_ART);
  else if (target === 'youtube') inputs.push('tooling/desktop/archive.mjs');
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
  if (
    /^(electron|@electron|steamworks\.js|steamworks-ffi-node|koffi|@koromix|@rbxts|roblox-ts)(\/|$)/.test(
      dep,
    )
  )
    return false;
  return (
    !dep.startsWith('@capacitor/') ||
    (target === 'mobile' && /^@capacitor\/(app|core|haptics)\//.test(dep))
  );
}

function checkModule(name, target) {
  const app =
    target === 'youtube'
      ? 'apps/web/src/playables/'
      : 'apps/' + target + '/src/';
  assert.ok(
    (name.startsWith(app) ||
      (target === 'youtube' && name === 'apps/web/src/shell.css') ||
      /^(?:index\.html$|(?:player|installed)\.css$|(?:games\/fury\/src|packages\/[^/]+\/src|node_modules)\/)/.test(
        name,
      )) &&
      runtimeLibrary(name, target),
    'Unexpected renderer import ' + name,
  );
}

function entries(target) {
  if (target === 'youtube')
    return [
      'apps/web/src/playables/main.tsx',
      'apps/web/src/playables/cloud.ts',
      'apps/web/src/playables/environment.ts',
    ];
  const native =
    target === 'desktop'
      ? 'apps/desktop/src/view/shaders.ts'
      : 'apps/mobile/src/native.ts';
  return ['apps/' + target + '/src/main.tsx', native];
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
  for (const name of ['games/fury/src/index.ts', ...entries(target)])
    assert.ok(names.has(name), 'Missing player entry ' + name);
  return fingerprint([...names].sort(compareText));
}

async function assemble(target, files, records) {
  if (target === 'youtube') {
    const { archive, manifest } = await playablesBundle(files, records);
    return { payload: archive, runtime: { playables: manifest } };
  }
  checkApplication(files, records);
  const runtime =
    target === 'desktop'
      ? await desktopHost(files, records)
      : mobileHost(files, records);
  files.set('app/player.json', Buffer.from(pretty({ target, files: records })));
  return { payload: files, runtime };
}

function summarize(target, stamp, count, audit) {
  const action = audit ? 'Verified' : 'Built';
  if (target === 'youtube') {
    const result = stamp.playables;
    writeSummary(
      '%s R%d YouTube Playables candidate at output/youtube/app/hoof-and-yeet.zip (%d files, %d B total, %d B ZIP, %d at or above the 512 KiB recommendation).',
      action,
      stamp.game.declared,
      count,
      result.total,
      result.zip,
      result.oversize.length,
    );
    return;
  }
  writeSummary(
    '%s R%d offline %s for %s at output/%s/app (%d renderer files, %d local modules).',
    action,
    stamp.game.declared,
    target,
    stamp.electron
      ? 'Electron ' + stamp.electron
      : 'Capacitor ' + stamp.capacitor,
    target,
    count,
    stamp.modules.count,
  );
}

/** Produce or independently reproduce one application without touching web dist. */
export async function buildInstalledPlayer(target, config, audit) {
  assert.ok(
    ['desktop', 'mobile', 'youtube'].includes(target),
    'Unknown player',
  );
  assert.equal(repo, config.root, 'Build from the workspace root');
  const out = join(repo, 'output');
  assert.equal(config.build.write, false);
  const before = installedPlayerInputs(target);
  const game = identity(targetRules([]));
  const { output } = await build({ ...config, logLevel: 'error' });
  const { files, records } = rendererFiles(config.publicDir, output, target);
  const { payload, runtime } = await assemble(target, files, records);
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
    installedPlayerInputs(target),
    before,
    'Source files changed while building. Retry after they settle.',
  );
  if (!audit) deliverPlayer(out, stamp, payload);
  verifyPlayer(out, stamp, payload);
  summarize(target, stamp, records.length, audit);
}
