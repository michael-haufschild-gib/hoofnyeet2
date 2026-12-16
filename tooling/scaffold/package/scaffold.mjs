/**
 * `pnpm kiln new package <name> --purpose "<what it is for>" [--deps a,b]
 * [--dom] [--layer n]`: a new @kiln package that passes verify as written.
 * It writes packages/<name>/ from templates.mjs, describes the package in
 * tooling/gates/manifest.json (layer one above its highest dependency unless
 * --layer says more, no tags, its deps, AGENTS.md due by the end of this
 * wave), adds it to the testkit's deps and, while the testkit keeps its own
 * layer table, to that table, then runs `pnpm gates:sync` so the root
 * tsconfig.json references it and every gate scopes it.
 */

import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { packageFiles } from './templates.mjs';

const MANIFEST = 'tooling/gates/manifest.json';
const TESTKIT = 'packages/testkit/src/index.ts';
const NAME = /^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/;
const BIN = join(import.meta.dirname, '..', '..', '..', 'node_modules', '.bin');
const GATES = join(import.meta.dirname, '..', '..', 'gates', 'gates.mjs');

/**
 * Scaffolds the package into the repository at `root`. Returns the problems
 * that stopped it (nothing written then) or the repo paths it wrote and the
 * wave its AGENTS.md is due by (gates:check requires it after that wave).
 */
export function scaffoldPackage(root, options) {
  const manifest = JSON.parse(readFileSync(join(root, MANIFEST), 'utf8'));
  const problems = optionProblems(root, manifest, options);
  if (problems.length > 0) return { problems, written: [], agentsDue: null };
  const spec = { ...options, layer: layerOf(manifest, options) };
  const files = Object.entries(packageFiles(spec)).map(([path, text]) => [
    `packages/${spec.name}/${path}`,
    text,
  ]);
  for (const [path, text] of files) put(root, path, text);
  describe(root, manifest, spec);
  const tableEdited = addToLayerTable(root, spec);
  const written = [
    ...files.map(([path]) => path),
    MANIFEST,
    ...(tableEdited ? [TESTKIT] : []),
  ];
  format(root, written);
  sync(root);
  return { problems: [], written, agentsDue: manifest.wave };
}

/** What is wrong with the requested name, deps, layer or purpose. */
function optionProblems(root, manifest, options) {
  return [
    nameProblem(root, manifest, options.name),
    ...options.deps.map((dep) => depProblem(manifest, dep)),
    layerProblem(manifest, options),
    purposeProblem(options.purpose),
  ].filter(Boolean);
}

/** A name that is not kebab-case or is taken. */
function nameProblem(root, manifest, name = '') {
  if (!NAME.test(name))
    return `[AGENT FIX]: package name \`${name}\` must be lowercase words joined by hyphens, such as \`particles\` or \`rig-pixi\`.`;
  const taken =
    existsSync(join(root, 'packages', name)) ||
    manifest.packages[name] ||
    inLayerTable(root, name);
  return taken
    ? `[AGENT FIX]: packages/${name} already exists (on disk, in the manifest or in the testkit layer table); pick a new name.`
    : null;
}

/** True when the testkit's layer table already has a row for `name`. */
function inLayerTable(root, name) {
  const path = join(root, TESTKIT);
  if (!existsSync(path)) return false;
  return new RegExp(`^\\s*'?${name}'?: \\{ dom:`, 'm').test(
    readFileSync(path, 'utf8'),
  );
}

/** A dependency that is not a package a package may depend on. */
function depProblem(manifest, dep) {
  if (manifest.packages[dep] && dep !== 'testkit') return null;
  const allowed = Object.keys(manifest.packages).filter(
    (key) => key !== 'testkit',
  );
  return `[AGENT FIX]: --deps names \`${dep}\`, which is not a package a package may depend on (${allowed.join(', ')}).`;
}

/** A requested layer at or below a dependency's. */
function layerProblem(manifest, { deps, layer }) {
  const floor = lowest(manifest, deps);
  if (layer === undefined || (Number.isInteger(layer) && layer > floor))
    return null;
  return `[AGENT FIX]: --layer ${layer} must be an integer above every dependency's layer (above ${floor}).`;
}

/** A purpose that cannot open the entry's TSDoc. */
function purposeProblem(purpose = '') {
  const phrase = purpose.trim();
  if (phrase !== '' && !/[.\n]$/.test(phrase) && !phrase.includes('*/'))
    return null;
  return '[AGENT FIX]: --purpose "<what the package is for>" is required: one phrase without a final period, the first line of its TSDoc and of its row in `pnpm gates:list`.';
}

/** The highest layer among the deps, or -1 without any. */
function lowest(manifest, deps) {
  return Math.max(
    -1,
    ...deps
      .map((dep) => manifest.packages[dep]?.layer)
      .filter(Number.isInteger),
  );
}

/** The requested layer, else one above the highest dependency. */
function layerOf(manifest, { deps, layer }) {
  return layer ?? lowest(manifest, deps) + 1;
}

/** Writes a file below `root`, creating its folders. */
function put(root, path, text) {
  mkdirSync(dirname(join(root, path)), { recursive: true });
  writeFileSync(join(root, path), text);
}

/** Adds the package to the manifest and to the testkit's deps. */
function describe(root, manifest, { name, layer, deps, dom }) {
  manifest.packages[name] = {
    layer,
    tags: [],
    deps,
    npm: [],
    dom,
    agents: manifest.wave,
  };
  const testkit = manifest.packages.testkit;
  if (testkit && !testkit.deps.includes(name)) testkit.deps.push(name);
  put(root, MANIFEST, `${JSON.stringify(manifest, null, 2)}\n`);
}

/**
 * Adds the package to the testkit's layer table and its EVERYTHING list,
 * when the testkit has them (until it reads the manifest instead). Returns
 * whether it edited the file.
 */
function addToLayerTable(root, { name, deps, dom }) {
  const path = join(root, TESTKIT);
  if (!existsSync(path)) return false;
  const text = readFileSync(path, 'utf8');
  if (!text.includes('const LAYERS')) return false;
  const row = `  '${name}': { dom: ${dom}, deps: [${deps.map((dep) => `'@kiln/${dep}'`).join(', ')}] },\n`;
  const edited = text
    .replace(
      /^(\s*)testkit: \{ dom: true, deps: EVERYTHING \},$/m,
      (line) => `${row}${line}`,
    )
    .replace(
      /^(\s*)'@kiln\/react',$/m,
      (line, indent) => `${line}\n${indent}'@kiln/${name}',`,
    );
  if (edited === text)
    throw new Error(
      `${TESTKIT} has a LAYERS table this scaffold cannot extend; add packages/${name} to it by hand.`,
    );
  writeFileSync(path, edited);
  return true;
}

/** Formats the edited files with the repository's oxfmt config. */
function format(root, paths) {
  const result = spawnSync(join(BIN, 'oxfmt'), paths, {
    cwd: root,
    encoding: 'utf8',
  });
  if (result.status !== 0)
    throw new Error(
      `oxfmt could not format ${paths.join(', ')}: ${result.stdout}${result.stderr}`,
    );
}

/** Runs gates:sync on the repository. */
function sync(root) {
  const result = spawnSync(process.execPath, [GATES, 'sync', '--root', root], {
    encoding: 'utf8',
  });
  if (result.status !== 0)
    throw new Error(
      `gates:sync failed after scaffolding: ${result.stdout}${result.stderr}`,
    );
}
