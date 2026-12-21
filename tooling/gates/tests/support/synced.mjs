/**
 * The synced fixture of the gates:sync, gates:check and gates:list tests: a
 * temporary repository holding the real manifest, rules and configs, with a
 * small transitional lib/fury and app of its own whose tags and exemptions
 * stand in for the real ones (so the tests do not move when Fury does).
 * It is built and synced once per test file; each test gets its own copy.
 */

import assert from 'node:assert/strict';
import {
  constants,
  cpSync,
  existsSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  copy,
  put,
  runScript,
  withTempDirectory,
} from '../../../lint-rules/test-support.js';

const repoRoot = join(import.meta.dirname, '..', '..', '..', '..');
const GATES = join(repoRoot, 'tooling', 'gates', 'gates.mjs');
const MANIFEST = 'tooling/gates/manifest.json';
const PACKAGE_FILES = ['package.json', 'tsconfig.json', 'tests/tsconfig.json'];
/** The UTF-8 text of `path` below `dir`. */
export function read(dir, path) {
  return readFileSync(join(dir, path), 'utf8');
}

/** Transitional files, each breaking the rule its exemption names. */
const TRANSITIONAL = {
  'lib/fury/sim.ts': 'export const grow = (step: number) => 2 ** step;\n',
  'lib/fury/contact.ts': 'export function never() {\n  return Infinity;\n}\n',
  'lib/fury/view/stage.ts':
    "import { Application } from 'pixi.js';\n\nexport const stage = () => new Application();\n",
  'lib/fury/save.ts':
    "export const load = () => localStorage.getItem('save');\n",
  'lib/fury/audio/sound.ts':
    "export const listen = (fn: () => void) =>\n  window.addEventListener('pointerdown', fn);\n",
  'apps/web/src/fury/fury-arena.tsx':
    "import { Sprite } from 'pixi.js';\n\nexport const arena = () =>\n  window.addEventListener('resize', () => Sprite);\n",
  'apps/web/src/main.tsx': 'export const main = 1;\n',
};

/** The rule, file, owner and last wave of each stand-in exemption. */
const EXEMPT = [
  ['kiln-pure-pow', 'lib/fury/sim.ts', 'W6-A', 6],
  ['kiln-pure-nonfinite', 'lib/fury/contact.ts', 'W6-A', 6],
  ['kiln-platform-owner', 'lib/fury/save.ts', 'W9-A', 9],
  ['kiln-platform-owner', 'apps/web/src/fury/fury-arena.tsx', 'W9-A', 9],
  ['kiln-platform-owner', 'lib/fury/audio/sound.ts', 'W10-A', 10],
  ['kiln-gpu-owner', 'lib/fury/view/stage.ts', 'W9-A', 9],
  ['pixi-confined', 'apps/web/src/fury/fury-arena.tsx', 'W9-A', 9],
].map(([rule, file, owner, until]) => ({ rule, file, owner, until }));

/** The fixture manifest's transitional tree, tags and exemptions. */
function standIns(manifest) {
  Object.assign(manifest, {
    legacy: ['lib/legacy'],
    transitional: ['lib/fury'],
    tagged: {
      pure: ['lib/fury/sim.ts', 'lib/fury/contact.ts'],
      view: ['lib/fury/view/**'],
      'legacy-io': ['lib/fury/save.ts', 'lib/fury/audio/sound.ts'],
      ui: ['apps/web/src/**'],
      'owns-storage': ['lib/fury/save.ts'],
    },
    exempt: EXEMPT,
  });
}

/** Runs one gates command against `dir`: its exit code and output. */
export function gates(dir, command) {
  return runScript(GATES, [command, '--root', dir]);
}

/** Runs one gates command against this repository: its exit code and output. */
export function gatesInRepo(command) {
  return runScript(GATES, [command]);
}

/** Rewrites the fixture manifest through `change`. */
export function editManifest(dir, change) {
  const manifest = JSON.parse(read(dir, MANIFEST));
  change(manifest);
  writeFileSync(join(dir, MANIFEST), JSON.stringify(manifest, null, 2));
}

/**
 * Runs `check` on a copy of the synced fixture and returns what it returns;
 * the copy is removed after.
 */
export function withSyncedRepo(check) {
  const source = syncedTemplate();
  return withTempDirectory((dir) => {
    cpSync(source, dir, {
      recursive: true,
      mode: constants.COPYFILE_FICLONE,
      verbatimSymlinks: true,
    });
    return check(dir);
  });
}

let template = '';

/** The synced fixture the tests copy, built on first use and removed when the test file's process exits. */
function syncedTemplate() {
  if (template !== '') return template;
  const dir = mkdtempSync(join(tmpdir(), 'kiln-synced-'));
  process.on('exit', () => rmSync(dir, { recursive: true, force: true }));
  buildFixture(dir);
  template = dir;
  return dir;
}

/** Writes every file the gates read into `dir` and runs gates:sync once. */
function buildFixture(dir) {
  copy(dir, 'tooling/gates', '.ast-grep', 'sgconfig.yml', '.oxfmtrc.json');
  copy(dir, '.oxlintrc.json', '.jscpd.json', 'tsconfig.json');
  copy(
    dir,
    '.dependency-cruiser.cjs',
    'apps/web/package.json',
    'apps/web/tsconfig.json',
  );
  for (const [path, text] of Object.entries(TRANSITIONAL)) put(dir, path, text);
  const packages = Object.keys(JSON.parse(read(repoRoot, MANIFEST)).packages);
  for (const name of packages)
    copy(dir, ...PACKAGE_FILES.map((file) => `packages/${name}/${file}`));
  symlinkSync(join(repoRoot, 'node_modules'), join(dir, 'node_modules'));
  editManifest(dir, (manifest) => {
    standIns(manifest);
    manifest.generators = manifest.generators.filter((generator) =>
      generator.files.every((path) => existsSync(join(dir, path))),
    );
  });
  assert.equal(gates(dir, 'sync').code, 0);
}
