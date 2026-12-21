/**
 * The files `pnpm gates:sync` writes from tooling/gates/manifest.json, each
 * rendered from its current text so hand-written parts (rule bodies,
 * messages, lint options) survive: every ast-grep rule's `files` and
 * `ignores`, the oxlint test and script override globs and size caps, the
 * jscpd paths, the root tsconfig.json project references, and the map block
 * of AGENTS.md. Texts are formatted with the repository's oxfmt config, so a
 * second sync writes nothing.
 */

import { spawnSync } from 'node:child_process';
import {
  existsSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, join } from 'node:path';
import { codeRoots } from './roots.mjs';
import { AST_GREP_SCOPES, astGrepScope, subdirectories } from './scopes.mjs';

const OXFMT = join(
  import.meta.dirname,
  '..',
  '..',
  'node_modules',
  '.bin',
  'oxfmt',
);

/** The comment gates:sync puts above the scope it writes into a rule. */
export const SCOPE_NOTE =
  '# files and ignores: written by `pnpm gates:sync` from tooling/gates/manifest.json; do not edit.';

/** The markers around the map block gates:sync writes into AGENTS.md. */
export const MAP_MARKERS = ['<!-- gates:map -->', '<!-- /gates:map -->'];
const [MAP_START, MAP_END] = MAP_MARKERS;

/**
 * Every generated file of the repository at `root` (or the ones in `only`):
 * [{path, current, expected}], where `current` is the text on disk and
 * `expected` the formatted text gates:sync would write; absent files are
 * left out.
 */
export function renderOutputs(root, manifest, only = null) {
  const rendered = [
    ...Object.keys(AST_GREP_SCOPES).map((id) => ({
      path: `.ast-grep/rules/${id}.yml`,
      render: (text) => withScope(text, astGrepScope(manifest, id, root)),
    })),
    {
      path: '.oxlintrc.json',
      render: (text) => withOxlintScopes(text, manifest),
    },
    { path: '.jscpd.json', render: (text) => withJscpdPaths(text, root) },
    {
      path: 'tsconfig.json',
      render: (text) => withReferences(text, root, manifest),
    },
    { path: 'AGENTS.md', render: (text) => withMap(text, manifest, root) },
  ]
    .filter((output) => only === null || only.includes(output.path))
    .map((output) => ({ ...output, current: readText(root, output.path) }))
    .filter((output) => output.current !== null)
    .map((output) => ({
      path: output.path,
      current: output.current,
      expected: output.render(output.current),
    }));
  return formatAll(root, rendered);
}

/** A repository file's text, or null when it does not exist. */
function readText(root, path) {
  const full = join(root, path);
  return existsSync(full) ? readFileSync(full, 'utf8') : null;
}

/** The rule YAML with its files and ignores replaced, placed before `rule:`. */
export function withScope(text, { files, ignores }) {
  const blocks = topLevelBlocks(text).filter(
    (block) => !/^(?:files|ignores):/.test(block[0]) && block[0] !== SCOPE_NOTE,
  );
  const scope = [[SCOPE_NOTE], yamlList('files', files)];
  if (ignores.length > 0) scope.push(yamlList('ignores', ignores));
  const at = blocks.findIndex((block) => block[0].startsWith('rule:'));
  blocks.splice(at === -1 ? blocks.length : at, 0, ...scope);
  return `${blocks.flat().join('\n')}\n`;
}

/** YAML lines grouped by top-level key; a comment line is its own group. */
function topLevelBlocks(text) {
  const blocks = [];
  for (const line of text.replace(/\n+$/, '').split('\n')) {
    const starts = blocks.length === 0 || /^[^\s-]/.test(line);
    if (starts) blocks.push([line]);
    else blocks.at(-1).push(line);
  }
  return blocks;
}

/**
 * A block-style YAML list of single-quoted strings; `[]` when empty, since
 * ast-grep reads a key with no items as no restriction at all.
 */
function yamlList(key, values) {
  if (values.length === 0) return [`${key}: []`];
  return [
    `${key}:`,
    ...values.map((value) => `  - '${value.replaceAll("'", "''")}'`),
  ];
}

/**
 * .oxlintrc.json with the test and script overrides aimed at the manifest's
 * `tests.dirs` and `scripts`, and the size caps taken from `caps`.
 */
export function withOxlintScopes(text, manifest) {
  const config = JSON.parse(text);
  const roles = {
    tests: manifest.tests.dirs.map((dir) => `${dir}/**`),
    scripts: [
      ...manifest.scripts.map((dir) => `${dir}/**`),
      '*.config.ts',
      '*.config.mjs',
    ],
  };
  const roleOf = (files) =>
    Object.keys(roles).find((role) =>
      files.some((glob) => glob.endsWith(`${role}/**`)),
    );
  let index = 0;
  const scoped = text.replace(/"files"\s*:\s*\[[^\]]*\]/g, (match) => {
    const role = roleOf(config.overrides[index++]?.files ?? []);
    return role ? `"files": ${JSON.stringify(roles[role])}` : match;
  });
  return withCaps(scoped, manifest.caps);
}

/** The text with each capped rule's first `max` (its top-level entry) set. */
function withCaps(text, caps) {
  const limits = {
    'max-lines': caps.maxLines,
    'max-lines-per-function': caps.functionLines,
    'kiln/cognitive-complexity': caps.cognitive,
  };
  let capped = text;
  for (const [rule, max] of Object.entries(limits)) {
    const pattern = new RegExp(
      `("${rule}"\\s*:\\s*\\[\\s*"error"\\s*,\\s*\\{\\s*"max"\\s*:\\s*)\\d+`,
    );
    capped = capped.replace(pattern, (_, head) => `${head}${max}`);
    const entry = JSON.parse(capped).rules?.[rule];
    if (entry?.[1]?.max !== max)
      throw new Error(
        `.oxlintrc.json rules["${rule}"] must be ["error", { "max": n, ... }] for gates:sync to set it.`,
      );
  }
  return capped;
}

/** .jscpd.json with `path` set to the existing code roots. */
function withJscpdPaths(text, root) {
  return `${JSON.stringify({ ...JSON.parse(text), path: codeRoots(root) }, null, 2)}\n`;
}

/** Root tsconfig.json references each workspace project and its tests project. */
function withReferences(text, root, manifest) {
  const packages = Object.keys(manifest.packages)
    .sort((left, right) => left.localeCompare(right))
    .map((name) => `packages/${name}`);
  const games = subdirectories(root, 'games').map((name) => `games/${name}`);
  const apps = Object.keys(manifest.apps)
    .sort()
    .map((name) => `apps/${name}`);
  const references = [...packages, ...games, ...apps]
    .flatMap((path) => [path, `${path}/tests`])
    .filter((path) => existsSync(join(root, path, 'tsconfig.json')))
    .map((path) => ({ path }));
  const config = JSON.parse(text);
  if (JSON.stringify(config.references ?? []) === JSON.stringify(references))
    return text;
  return `${JSON.stringify({ ...config, references }, null, 2)}\n`;
}

/** AGENTS.md with the block between the map markers rewritten. */
function withMap(text, manifest, root) {
  const start = text.indexOf(MAP_START);
  const end = text.indexOf(MAP_END);
  if (start === -1 || end < start) return text;
  const table = mapRows(manifest, root).map((row) => `| ${row.join(' | ')} |`);
  const block = [
    MAP_START,
    '',
    '| Path | Layer | May import | Agent notes |',
    '| --- | --- | --- | --- |',
    ...table,
    '',
    MAP_END,
  ];
  return (
    text.slice(0, start) + block.join('\n') + text.slice(end + MAP_END.length)
  );
}

/** One map row per package, game folder and app: path, layer, imports, AGENTS.md. */
function mapRows(manifest, root) {
  const notes = (path) =>
    existsSync(join(root, path, 'AGENTS.md')) ? `\`${path}/AGENTS.md\`` : '-';
  const imports = (deps, npm) =>
    [
      ...deps.map((dep) => (dep.includes('/') ? dep : `@kiln/${dep}`)),
      ...npm,
    ].join(', ') || '-';
  return [
    ...Object.entries(manifest.packages).map(([name, spec]) => [
      `\`packages/${name}\``,
      String(spec.layer),
      spec.layer === 'T'
        ? 'any package (tests only)'
        : imports(spec.deps, spec.npm),
      notes(`packages/${name}`),
    ]),
    ...Object.entries(manifest.games.folders).map(([folder, spec]) => [
      `\`games/<g>/src/${folder}\``,
      'game',
      spec.deps ? imports(spec.deps, []) : 'any',
      '-',
    ]),
    ...Object.entries(manifest.apps).map(([name, spec]) => [
      `\`apps/${name}/src\``,
      'app',
      [`@game/${spec.game}`, 'Kiln entries', ...spec.npm].join(', '),
      notes(`apps/${name}`),
    ]),
  ];
}

/** The outputs with `expected` run through oxfmt with the repository config, in one call. */
function formatAll(root, outputs) {
  const work = mkdtempSync(join(tmpdir(), 'kiln-gates-'));
  try {
    const names = outputs.map(
      (output, index) => `${index}-${basename(output.path).replace(/^\./, '')}`,
    );
    outputs.forEach((output, index) =>
      writeFileSync(join(work, names[index]), output.expected),
    );
    const config = join(root, '.oxfmtrc.json');
    const args = [...(existsSync(config) ? ['-c', config] : []), ...names];
    const result = spawnSync(OXFMT, args, { cwd: work, encoding: 'utf8' });
    if (result.status !== 0)
      throw new Error(
        `oxfmt could not format the gate outputs: ${result.stdout}${result.stderr}`,
      );
    return outputs.map((output, index) => ({
      ...output,
      expected: readFileSync(join(work, names[index]), 'utf8'),
    }));
  } finally {
    rmSync(work, { recursive: true, force: true });
  }
}
