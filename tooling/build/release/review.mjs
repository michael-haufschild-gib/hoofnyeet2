import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { lstatSync, readdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import {
  digest,
  identity,
  pretty,
  targetRules,
} from '../../portable/identity.mjs';
import { local, repo } from '../../portable/source.mjs';
import { rendererFiles } from '../renderer.mjs';
import {
  localEvidence,
  recordDigest,
  reportedVersion,
  requireEvidence,
  reviewBytes,
  reviewData,
  reviewFolder,
} from './evidence.mjs';
import {
  desktopEvidence,
  mobileEvidence,
  mobileReleaseEvidence,
  syncedProjects,
} from './native.mjs';
import { installedInventory, webInventory, webProfile } from './players.mjs';
import { studioEvidence } from './studio.mjs';

function git(...args) {
  return execFileSync(
    'git',
    ['--no-optional-locks', '-c', 'core.fsmonitor=false', ...args],
    { cwd: repo, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] },
  );
}

function checkout() {
  const commit = git('rev-parse', 'HEAD').trim();
  assert.match(commit, /^[a-f0-9]{40,64}$/);
  const contentTree = git('rev-parse', 'HEAD:games/fury/src/content').trim();
  assert.match(contentTree, /^[a-f0-9]{40,64}$/);
  return {
    commit,
    contentTree,
    main: git('branch', '--show-current').trim() === 'main',
    dirty: git('status', '--porcelain', '--untracked-files=normal').length > 0,
  };
}

function reference({ root, game, catalog }) {
  const { packageManager } = reviewData(root, 'package.json');
  assert.match(packageManager, /^pnpm@\d+\.\d+\.\d+$/);
  return {
    rules: game.declared,
    hz: game.hz,
    saveSchema: game.saveVersion,
    identity: recordDigest(game),
    rulesRegistry: game.authority,
    recordings: game.logs.length,
    publicRevision: recordDigest(catalog),
    publicFiles: catalog.length,
    lockfile: digest(reviewBytes(root, 'pnpm-lock.yaml')),
    packageManagerPin: packageManager,
    reviewNode: reportedVersion(process.versions.node),
    installedVite: reportedVersion(local('vite/package.json').version),
  };
}

function child(parent, check) {
  if (parent.status !== 'observed') return parent;
  return localEvidence(() => check(parent));
}

async function inventories(context) {
  const { root } = context;
  const desktop = await localEvidence(() =>
    installedInventory(context, 'desktop'),
  );
  const mobile = await localEvidence(async () =>
    syncedProjects(root, await installedInventory(context, 'mobile')),
  );
  const targets = {
    web: await localEvidence(() => webInventory(root)),
    macOS: await child(desktop, (p) =>
      desktopEvidence(root, 'darwin-universal', p),
    ),
    windows: await child(desktop, (p) => desktopEvidence(root, 'win32-x64', p)),
    android: await child(mobile, (p) => mobileEvidence(p, 'android')),
    iOS: await child(mobile, (p) => mobileEvidence(p, 'ios')),
    roblox: await localEvidence(() => studioEvidence(context)),
  };
  return privateStages(context, targets, desktop, mobile);
}

const steamTargets = new Map([
  ['win32-x64', ['steamWindows', 'windows']],
  ['darwin-universal', ['steamMacOS', 'macOS']],
]);

/** Absent optional outputs are normal. Unknown entries never become output keys or diagnostics. */
export async function privateStages(context, targets, desktop, mobile) {
  const { root } = context;
  const output = join(root, 'output');
  const optional = { throwIfNoEntry: false };
  if (!lstatSync(output, optional)?.isDirectory()) return targets;
  if (lstatSync(join(output, 'youtube'), optional))
    targets.youtube = await localEvidence(() =>
      installedInventory(context, 'youtube'),
    );
  if (lstatSync(join(output, 'mobile-release'), optional))
    targets.mobileRelease = await child(mobile, (s) =>
      mobileReleaseEvidence(root, s),
    );
  if (!lstatSync(join(output, 'desktop-steam'), optional)) return targets;
  const listing = await localEvidence(() => ({
    names: readdirSync(reviewFolder(output, 'desktop-steam')),
  }));
  if (listing.status !== 'observed') return { ...targets, steam: listing };
  for (const target of listing.names) {
    const keys = steamTargets.get(target);
    if (!keys) targets.steam = { status: 'invalid-inventory' };
    else {
      const [key, stock] = keys;
      targets[key] = await child(desktop, (p) =>
        desktopEvidence(root, target, p, targets[stock] ?? {}),
      );
    }
  }
  return targets;
}

function prerequisites(targets) {
  return {
    all: [
      'clean build-time commit and release tag',
      'tested binaries and matching source maps',
      'candidate-bound launch and sustained performance reports',
      'physical device qualification and independent approval',
      'two-build recovery with newer saves preserved',
    ],
    web: 'retained HTML, routes and lazy chunks',
    macOS: 'signed and notarized app, native binding and depot branch pair',
    windows: 'signed x64 package, native binding and depot branch pair',
    android: 'signed installed splits and higher-numbered corrective build',
    iOS: 'signed archive and higher-numbered corrective build',
    roblox: 'published place and asset map pair with old sessions draining',
    ...((targets.steamWindows || targets.steamMacOS || targets.steam) && {
      steam:
        'independent SDK and content audit, client sessions, signatures and tested depot pair',
    }),
    ...(targets.mobileRelease && {
      mobileRelease:
        'independent settings audit, separate AAB and XCArchive evidence, signing and recovery',
    }),
    ...(targets.youtube && {
      youtube: 'compressed startup, portal runtime, cloud save and recovery',
    }),
  };
}

async function review() {
  assert.equal(repo, resolve(import.meta.dirname, '../../..'));
  const head = checkout();
  const context = {
    root: repo,
    game: identity(targetRules([])),
    tracked: new Set(git('ls-files', '--cached', '-z').split('\0')),
    catalog: rendererFiles(reviewFolder(repo, 'public'), [], 'web').records,
  };
  const observed = reference(context);
  const targets = await inventories(context);
  const webMeasurement = await localEvidence(() =>
    webProfile(repo, head.commit),
  );
  requireEvidence(checkout(), head, 'checkout-changed');
  return {
    checkout: head,
    reference: observed,
    targets,
    webMeasurement,
    missingProof: prerequisites(targets),
  };
}

if (import.meta.main) {
  const result = await localEvidence(review);
  const incomplete =
    result.status !== 'observed' ||
    !result.checkout.main ||
    result.checkout.dirty ||
    Object.values(result.targets).some((item) => item.status !== 'observed');
  process.stdout.write(
    pretty({
      scope: 'local-development-inventories',
      buildCommit: 'unbound',
      promotion: 'blocked',
      ...result,
      status:
        incomplete && result.status === 'observed'
          ? 'incomplete'
          : result.status,
    }),
  );
  if (incomplete) process.exitCode = 1;
}
