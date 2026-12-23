/**
 * Tests for `pnpm kiln new package` (tooling/scaffold/package): the package
 * it writes into a fixture repository passes the static gates verify runs
 * there and its own contract test, and bad requests are refused before
 * anything is written. The fixture's core is empty and its testkit entry
 * holds only the package contract (the real entry without its re-exports of
 * the fakes), so the test does not move with their contents.
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { GATES, gateFixture, plant, runIn } from './support/fixture.mjs';

const repoRoot = join(import.meta.dirname, '..', '..', '..');
const CONTRACT = [
  'node',
  ['--import', 'tsx', '--test', 'packages/probe-kit/tests/contract.test.ts'],
];

/** Some sources named in fixture docs exist only in the real tree, where doc-refs runs. */
const STATIC = Object.entries(GATES)
  .filter(([name]) => name !== 'doc-refs')
  .map(([, gate]) => gate);

/** The real testkit entry without its re-exports of other testkit modules. */
function contractOnly() {
  const entry = readFileSync(
    join(repoRoot, 'packages/testkit/src/index.ts'),
    'utf8',
  );
  return entry.replace(/^export (?:\*|\{[^}]*\}) from '\.\/[^']+';\n\n?/gm, '');
}

/** The packages besides core and testkit, which the empty core cannot build. */
const DROPPED = ['assets', 'audio', 'platform'];

// Release tooling imports the launcher's URL, awards and pack tables and
// Studio's build receipts. Use the real modules without launching a player.
function releaseInputs(root) {
  const desktop = 'apps/desktop/';
  for (const path of [
    'apps/desktop/package.json',
    'apps/desktop/main/origin.mjs',
    'apps/desktop/main/awards.mjs',
    'apps/desktop/main/pack-data.mjs',
    'apps/roblox/package.json',
    'apps/roblox/tsconfig.json',
    'apps/roblox/scripts/project.ts',
    'apps/roblox/scripts/artifacts.mjs',
    'apps/roblox/scripts/inputs.mjs',
    'apps/roblox/scripts/link.mjs',
    'apps/roblox/scripts/paths.mjs',
    'apps/roblox/scripts/projected.mjs',
    'apps/roblox/scripts/runner.mjs',
  ]) {
    plant(root, path, readFileSync(join(repoRoot, path), 'utf8'));
  }
  const project = desktop + 'tsconfig.json';
  const config = readFileSync(join(repoRoot, project), 'utf8');
  plant(
    root,
    project,
    config.replace(/"references": \[[^\]]*\]/, '"references": []'),
  );
  plant(root, desktop + 'src/main.tsx', 'export {};\n');
}

/** Runs `check` on a fresh fixture with an empty core, then removes it. */
async function withScaffoldRepo(check) {
  const root = gateFixture(
    (manifest) => {
      for (const name of DROPPED) delete manifest.packages[name];
      manifest.packages.testkit.deps = ['core'];
      const full = JSON.parse(
        readFileSync(join(repoRoot, 'tooling/gates/manifest.json'), 'utf8'),
      );
      manifest.apps.desktop = full.apps.desktop;
      manifest.apps.roblox = full.apps.roblox;
    },
    (dir) => {
      releaseInputs(dir);
      for (const name of DROPPED)
        rmSync(join(dir, 'packages', name), { recursive: true });
      const config = join(dir, 'packages/testkit/tsconfig.json');
      const core =
        '"references": [\n    {\n      "path": "../core"\n    }\n  ]';
      const text = readFileSync(config, 'utf8');
      writeFileSync(config, text.replace(/"references": \[[^]*\]/, core));
      for (const name of ['core', 'testkit'])
        rmSync(join(dir, 'packages', name, 'src'), { recursive: true });
      plant(
        dir,
        'packages/core/src/index.ts',
        '/** An empty core for the scaffold fixture. */\nexport {};\n',
      );
      plant(dir, 'packages/testkit/src/index.ts', contractOnly());
      // Benchmarks and the achievement exporter import Fury. The fixture
      // checks those paths but its empty core cannot build the simulation.
      for (const file of [
        'games/fury/src/save/save.ts',
        'games/fury/src/sim/combat/kick.ts',
        'games/fury/src/sim/def.ts',
        'games/fury/src/sim/gear/feats.ts',
        'games/fury/tests/support/fury-bot.ts',
      ]) {
        assert.equal(existsSync(join(repoRoot, file)), true, file);
        plant(dir, file, 'export {};\n');
      }
    },
  );
  try {
    return await check(root);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
}

/** Runs `kiln` with `args` in the fixture. */
function kiln(root, ...args) {
  return runIn(root, ['node', ['tooling/scaffold/package/kiln.mjs', ...args]]);
}

/** The output of each command that failed in the fixture. */
async function failures(root, commands) {
  const results = await Promise.all(
    commands.map((command) => runIn(root, command)),
  );
  return results
    .filter((result) => result.code !== 0)
    .map((result) => result.output);
}

void test('a scaffolded package is described in the manifest and passes every static gate and its contract test', async () => {
  await withScaffoldRepo(async (root) => {
    const made = await kiln(
      root,
      'new',
      'package',
      'probe-kit',
      '--purpose',
      'probe-kit layout for the scaffold test',
    );
    assert.equal(made.code, 0, made.output);
    const manifest = JSON.parse(
      readFileSync(join(root, 'tooling/gates/manifest.json'), 'utf8'),
    );
    assert.deepEqual(manifest.packages['probe-kit'], {
      layer: 1,
      tags: [],
      deps: ['core'],
      npm: [],
      dom: false,
      agents: manifest.wave,
    });
    assert.match(
      made.output,
      new RegExp(
        `Write packages/probe-kit/AGENTS\\.md .*during wave ${manifest.wave}: gates:check requires it once the manifest wave passes ${manifest.wave}`,
      ),
    );
    assert.match(
      readFileSync(join(root, 'tsconfig.json'), 'utf8'),
      /"path": "packages\/probe-kit\/tests"/,
    );
    assert.deepEqual(await failures(root, [...STATIC, CONTRACT]), []);
  });
});

void test('a page package scaffolded with --dom compiles with DOM types and its contract test passes', async () => {
  await withScaffoldRepo(async (root) => {
    const made = await kiln(
      root,
      'new',
      'package',
      'probe-kit',
      '--dom',
      '--purpose',
      'probe-kit drawing in the page',
    );
    assert.equal(made.code, 0, made.output);
    assert.match(
      readFileSync(join(root, 'packages/probe-kit/tsconfig.json'), 'utf8'),
      /"DOM"/,
    );
    assert.deepEqual(
      await failures(root, [GATES.typecheck, GATES['gates:check'], CONTRACT]),
      [],
    );
  });
});

void test('a bad name, a taken name, an unknown dependency or a missing purpose is refused and nothing is written', async () => {
  await withScaffoldRepo(async (root) => {
    const before = readFileSync(
      join(root, 'tooling/gates/manifest.json'),
      'utf8',
    );
    const refused = await kiln(
      root,
      'new',
      'package',
      'Widget',
      '--deps',
      'core,nope',
    );
    assert.equal(refused.code, 1);
    for (const pattern of [
      /package name `Widget` must be lowercase words/,
      /--deps names `nope`/,
      /--purpose "<what the package is for>" is required/,
    ])
      assert.match(refused.output, pattern);
    const taken = await kiln(
      root,
      'new',
      'package',
      'core',
      '--purpose',
      'a second core',
    );
    assert.match(taken.output, /packages\/core already exists/);
    const listed = await kiln(
      root,
      'new',
      'package',
      'rig',
      '--purpose',
      'a rig the testkit table already lists',
    );
    assert.match(
      listed.output,
      /packages\/rig already exists \(on disk, in the manifest or in the testkit layer table\)/,
    );
    assert.equal(
      readFileSync(join(root, 'tooling/gates/manifest.json'), 'utf8'),
      before,
    );
    assert.equal(existsSync(join(root, 'packages/Widget')), false);
  });
});
