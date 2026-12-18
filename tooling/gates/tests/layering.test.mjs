/**
 * Tests for the layering rules tooling/gates/layering.mjs builds from the
 * manifest, cruised through the real .dependency-cruiser.cjs in a fixture
 * repository with one planted import per rule: each rule fires on its plant,
 * and the imports the design allows (a package's own deps through their
 * entry, pixi.js in view code, React in the app, the legacy tree, an exempted
 * file) stay quiet.
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import {
  mkdtempSync,
  readFileSync,
  realpathSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { cruise } from 'dependency-cruiser';
import { copy, put } from '../../lint-rules/test-support.js';

const repoRoot = join(import.meta.dirname, '..', '..', '..');
const MANIFEST = 'tooling/gates/manifest.json';

/** One planted file per rule, plus the allowed imports beside them. */
const PLANTS = {
  'packages/core/src/index.ts': "import '../../rig/src/index.ts';\n",
  'packages/core/src/draw.ts': "import 'pixi.js';\n",
  'packages/core/tests/a.test.ts':
    "import '../../render/src/index.ts';\nimport 'fast-check';\n",
  'packages/rig/src/index.ts':
    "import '../../core/src/draw.ts';\nimport '../../core/src/index.ts';\n",
  'packages/render/src/index.ts':
    "import 'pixi.js';\nimport '../../../app/shell.ts';\n",
  'packages/testkit/src/index.ts': 'export const fake = 1;\n',
  'games/a/src/view/v.ts':
    "import '../../../b/src/sim/s.ts';\nimport '../ui/panel.ts';\nimport 'pixi.js';\n",
  'games/b/src/sim/s.ts':
    "import '../view/v.ts';\nimport '../../../../packages/core/src/index.ts';\n",
  'games/b/src/view/v.ts': 'export const v = 1;\n',
  'games/a/src/ui/panel.ts': "import '../view/v.ts';\nimport 'react';\n",
  'app/shell.ts':
    "import '../packages/testkit/src/index.ts';\nimport 'react';\n",
  'app/arena.ts': "import 'pixi.js';\n",
  'app/other.ts': "import 'pixi.js';\n",
  'tests/r.test.ts': "import 'react';\n",
  'games/fury/src/legacy/old.ts': "import 'pixi.js';\nimport 'react';\n",
};

/** "rule from to-prefix" for every violation the layering rules find in the plants. */
async function violations() {
  // The resolver reports real paths; a symlinked temp root would match nothing.
  const dir = realpathSync(mkdtempSync(join(tmpdir(), 'kiln-layering-')));
  try {
    copy(dir, '.dependency-cruiser.cjs', 'tooling/gates');
    for (const name of ['core', 'rig', 'testkit'])
      copy(dir, `packages/${name}/package.json`);
    // Render declares pixi.js; without its dependencies the plant's pixi.js import is undeclared.
    const { dependencies: _declared, ...render } = JSON.parse(
      readFileSync(join(repoRoot, 'packages/render/package.json'), 'utf8'),
    );
    put(dir, 'packages/render/package.json', JSON.stringify(render));
    const manifest = JSON.parse(readFileSync(join(repoRoot, MANIFEST), 'utf8'));
    manifest.exempt = [
      { rule: 'pixi-confined', file: 'app/arena.ts', owner: 'W9-A', until: 9 },
    ];
    manifest.legacy = ['games/fury/src/legacy'];
    writeFileSync(join(dir, MANIFEST), JSON.stringify(manifest));
    put(
      dir,
      'package.json',
      JSON.stringify({
        dependencies: { 'pixi.js': '8.16.0', react: '19.2.6' },
        devDependencies: { 'fast-check': '4.11.0' },
      }),
    );
    for (const [path, text] of Object.entries(PLANTS)) put(dir, path, text);
    symlinkSync(join(repoRoot, 'node_modules'), join(dir, 'node_modules'));
    const { forbidden, options } = createRequire(import.meta.url)(
      join(dir, '.dependency-cruiser.cjs'),
    );
    const { tsConfig: _unused, ...cruiseOptions } = options;
    const ruleSet = {
      forbidden: forbidden.filter(
        (rule) => !['no-circular', 'not-to-unresolvable'].includes(rule.name),
      ),
    };
    const result = await cruise(['packages', 'games', 'app', 'tests'], {
      ...cruiseOptions,
      baseDir: dir,
      validate: true,
      ruleSet,
    });
    return result.output.summary.violations.map(
      (found) =>
        `${found.rule.name} ${found.from} ${found.to.replace(/^.*node_modules\//, '')}`,
    );
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

const found = await violations();

/** True when a violation of `rule` from `from` was reported. */
const fired = (rule, from) =>
  found.some((line) => line.startsWith(`${rule} ${from} `));

void test('a package importing a package its manifest entry does not list breaks kiln-deps', () => {
  assert.equal(fired('kiln-deps-core', 'packages/core/src/index.ts'), true);
  assert.equal(fired('kiln-deps-rig', 'packages/rig/src/index.ts'), false);
});

void test('package tests reaching another package break kiln-tests; an undeclared npm import in src breaks kiln-npm, root test tooling does not', () => {
  assert.equal(fired('kiln-tests-core', 'packages/core/tests/a.test.ts'), true);
  assert.equal(fired('kiln-npm-core', 'packages/core/src/draw.ts'), true);
  assert.equal(fired('kiln-npm-render', 'packages/render/src/index.ts'), true);
  assert.equal(fired('kiln-npm-core', 'packages/core/tests/a.test.ts'), false);
});

void test('importing a file a package does not export breaks public-entry-only, its entry does not', () => {
  const inside = found.filter((line) =>
    line.startsWith('public-entry-only-core packages/rig/src/index.ts '),
  );
  assert.deepEqual(inside, [
    'public-entry-only-core packages/rig/src/index.ts packages/core/src/draw.ts',
  ]);
});

void test('the engine importing the app and one game importing another break engine and isolation rules', () => {
  assert.equal(
    fired('engine-not-to-games', 'packages/render/src/index.ts'),
    true,
  );
  assert.equal(fired('games-isolated', 'games/a/src/view/v.ts'), true);
});

void test('a game sim importing its view breaks sim-pure while the core entry is allowed', () => {
  const sim = found.filter((line) =>
    line.startsWith('sim-pure games/b/src/sim/s.ts '),
  );
  assert.deepEqual(sim, [
    'sim-pure games/b/src/sim/s.ts games/b/src/view/v.ts',
  ]);
});

void test('view importing ui, and ui importing view or pixi.js, break the ui direction rules', () => {
  assert.equal(fired('no-ui-below', 'games/a/src/view/v.ts'), true);
  assert.equal(fired('ui-reads-snapshots', 'games/a/src/ui/panel.ts'), true);
});

void test('pixi.js outside view code and its owners breaks pixi-confined unless exempted or legacy', () => {
  const pixi = found
    .filter((line) => line.startsWith('pixi-confined '))
    .map((line) => line.split(' ')[1]);
  assert.deepEqual(pixi.sort(), ['app/other.ts', 'packages/core/src/draw.ts']);
});

void test('React outside the app, a game ui and packages/react breaks react-confined', () => {
  const react = found
    .filter((line) => line.startsWith('react-confined '))
    .map((line) => line.split(' ')[1]);
  assert.deepEqual(react, ['tests/r.test.ts']);
});

void test('shipped app code importing the testkit package breaks the testkit-dev-only rule', () => {
  assert.equal(fired('testkit-dev-only', 'app/shell.ts'), true);
});
