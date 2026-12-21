/**
 * A fixture repository with this repository's gate configuration and
 * tooling, for tests that run the real gates the way tooling/verify.sh does
 * (from the fixture root, its own copies of the scripts): the configs,
 * tooling/ without its areas' tests, the hook and CI workflow the wiring check reads, @kiln/testkit
 * and the packages it imports, empty baselines, and node_modules linked entry by entry so
 * a build cache the gates write stays inside the fixture. It is a git work
 * tree without commits, so `git ls-files` lists its files. The manifest is the real one with its packages narrowed to the
 * ones present and its transitional tags, exemptions and absent generators
 * dropped; `gates:sync` has run on it.
 */

import { execFile, execFileSync } from 'node:child_process';
import {
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  realpathSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, relative } from 'node:path';

const REPO = join(import.meta.dirname, '..', '..', '..', '..');
const MANIFEST = 'tooling/gates/manifest.json';

/** Root files and folders the gates read, copied as they are. */
const COPIED = [
  'tooling',
  '.githooks',
  '.github/workflows',
  '.gitignore',
  '.ast-grep/rules',
  '.ast-grep/rule-tests',
  'sgconfig.yml',
  '.oxlintrc.json',
  '.oxfmtrc.json',
  '.jscpd.json',
  '.dependency-cruiser.cjs',
  'tsconfig.json',
  'tsconfig.base.json',
  'tsconfig.strict.json',
  'package.json',
  'pnpm-workspace.yaml',
];

/**
 * Tooling's own tests, left out: no gate needs them, and they may import app,
 * game or test code the fixture does not hold.
 */
const TOOLING_TESTS = /^tooling\/[^/]+\/tests(?:\/|$)/;

/**
 * The packages the fixture holds, @kiln/testkit and the packages its src
 * imports; their src and configs are copied.
 */
const PACKAGES = ['core', 'assets', 'audio', 'platform', 'testkit'];

/** Empty baselines: the fixture starts with no recorded debt. */
const BASELINES = {
  '.ast-grep/lint-baseline.json': '[]\n',
  '.guardrails/depcruise-known-violations.json': '[]\n',
  '.guardrails/duplicate-export-names.json': '[]\n',
  '.guardrails/jscpd-baseline.json': '{ "version": 1, "fingerprints": {} }\n',
  '.guardrails/tsc-strict-baseline.json': '[]\n',
};

const BIN = 'node_modules/.bin';
const ROOTS = '$(node tooling/gates/roots.mjs)';

/**
 * The static gates of tooling/verify.sh as it runs them from a repository
 * root, by step: [command, args]. `lint` is its oxlint half; the folder cap,
 * the integrity check and the wiring check, which `pnpm lint` runs after it,
 * are their own entries.
 */
export const GATES = {
  format: [`${BIN}/oxfmt`, ['--check']],
  typecheck: [`${BIN}/tsc`, ['-b']],
  'strict-ratchet': ['node', ['tooling/guardrails/tsc-ratchet.mjs']],
  lint: ['sh', ['-c', `${BIN}/oxlint ${ROOTS}`]],
  'lint-config-integrity': ['node', ['tooling/lint/lint-config-integrity.mjs']],
  'folder-structure': ['node', ['tooling/lint/lint-folder-structure.mjs']],
  'check-wiring': ['node', ['tooling/guardrails/check-wiring.mjs']],
  'ast-grep-ratchet': ['node', ['tooling/guardrails/ast-grep-ratchet.mjs']],
  duplication: ['node', ['tooling/guardrails/duplication.mjs']],
  'file-size': ['node', ['tooling/guardrails/file-size.mjs']],
  'unique-exports': ['node', ['tooling/guardrails/unique-exports.mjs']],
  architecture: [
    'sh',
    [
      '-c',
      `${BIN}/depcruise ${ROOTS} --config .dependency-cruiser.cjs --ignore-known .guardrails/depcruise-known-violations.json`,
    ],
  ],
  'doc-refs': ['node', ['tooling/docs/check.mjs']],
  'gates:check': ['node', ['tooling/gates/gates.mjs', 'check']],
};

/** Runs a command in `root`: its exit code and all it printed, after the command line. */
export function runIn(root, [command, args]) {
  return new Promise((resolve) => {
    execFile(
      command,
      args,
      { cwd: root, maxBuffer: 1 << 28 },
      (error, stdout, stderr) =>
        resolve({
          code: error ? (error.code ?? 1) : 0,
          output: `$ ${command} ${args.join(' ')}\n${stdout}${stderr}`,
        }),
    );
  });
}

/** Writes a file below `root`, creating its folders. */
export function plant(root, path, text) {
  mkdirSync(dirname(join(root, path)), { recursive: true });
  writeFileSync(join(root, path), text);
}

/**
 * Creates the fixture in a new temporary directory and returns its real
 * path. Before gates:sync, `change` edits the manifest and `populate` adds
 * files (a new package's tsconfig must exist for sync to reference it). The
 * caller removes the directory.
 */
export function gateFixture(change = () => {}, populate = () => {}) {
  const root = realpathSync(mkdtempSync(join(tmpdir(), 'kiln-fixture-')));
  for (const path of COPIED)
    cpSync(join(REPO, path), join(root, path), {
      recursive: true,
      filter: (source) => !TOOLING_TESTS.test(relative(REPO, source)),
    });
  for (const name of PACKAGES)
    for (const part of ['package.json', 'tsconfig.json', 'src'])
      cpSync(
        join(REPO, 'packages', name, part),
        join(root, 'packages', name, part),
        {
          recursive: true,
        },
      );
  for (const [path, text] of Object.entries(BASELINES)) plant(root, path, text);
  plant(root, '.guardrails/file-size-allowlist.json', allowlistFor(root));
  linkNodeModules(root);
  linkWorkspace(root);
  execFileSync('git', ['init', '-q'], { cwd: root });
  const manifest = narrowedManifest(root);
  change(manifest);
  populate(root);
  plant(root, MANIFEST, `${JSON.stringify(manifest, null, 2)}\n`);
  execFileSync(join(root, 'node_modules', '.bin', 'oxfmt'), [MANIFEST], {
    cwd: root,
  });
  execFileSync(process.execPath, ['tooling/gates/gates.mjs', 'sync'], {
    cwd: root,
    encoding: 'utf8',
  });
  return root;
}

/** The real file-size allowlist, kept to the files the fixture has. */
function allowlistFor(root) {
  const entries = JSON.parse(
    readFileSync(join(REPO, '.guardrails/file-size-allowlist.json'), 'utf8'),
  ).filter((entry) => existsSync(join(root, entry.file)));
  return `${JSON.stringify(entries, null, 2)}\n`;
}

/** node_modules with a link per entry, its build cache a real folder. */
function linkNodeModules(root) {
  const modules = join(REPO, 'node_modules');
  mkdirSync(join(root, 'node_modules', '.cache'), { recursive: true });
  for (const name of readdirSync(modules))
    if (name !== '.cache')
      symlinkSync(join(modules, name), join(root, 'node_modules', name));
}

/** Each package's @kiln dependencies linked as pnpm links them. */
function linkWorkspace(root) {
  for (const name of PACKAGES) {
    const { dependencies = {} } = JSON.parse(
      readFileSync(join(root, 'packages', name, 'package.json'), 'utf8'),
    );
    for (const dependency of Object.keys(dependencies)) {
      const [scope, folder] = dependency.split('/');
      if (scope !== '@kiln' || !PACKAGES.includes(folder)) continue;
      const link = join(root, 'packages', name, 'node_modules', scope);
      mkdirSync(link, { recursive: true });
      symlinkSync(join('..', '..', '..', folder), join(link, folder));
    }
  }
}

/** The real manifest, describing only what the fixture holds. */
function narrowedManifest(root) {
  const manifest = JSON.parse(readFileSync(join(REPO, MANIFEST), 'utf8'));
  manifest.packages = Object.fromEntries(
    PACKAGES.map((name) => [name, manifest.packages[name]]),
  );
  manifest.packages.testkit.deps = manifest.packages.testkit.deps.filter(
    (name) => PACKAGES.includes(name),
  );
  manifest.apps = {};
  manifest.tagged = {};
  manifest.exempt = [];
  manifest.generators = manifest.generators.filter((generator) =>
    generator.files.every((file) => existsSync(join(root, file))),
  );
  return manifest;
}
