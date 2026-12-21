#!/usr/bin/env node
/**
 * Fails when a document or guardrail message points at something that does
 * not exist, or an agent doc outgrows what an agent can load.
 *
 * Agents follow these pointers literally: a message naming a moved file or a
 * renamed export sends the fix to the wrong place. Checked:
 *
 * - paths: backticked in Markdown (the root docs, .claude/ and every document
 *   under a code root of tooling/gates/manifest.json, such as a package's
 *   AGENTS.md) and bare in guardrail configs (`.ast-grep/rules`,
 *   `.dependency-cruiser.cjs`); `<path>.ts#Symbol` must be exported there;
 * - `@kiln/<pkg>#Symbol`, `@game/<g>#Symbol` and `@app/<app>#Symbol`, in documents, configs
 *   and tooling messages: the package exists and its entry exports the symbol,
 *   through `export *` too (tooling/gates/docs/symbols.mjs);
 * - `[ast-grep:…]`, `[depcruise:…]`, `[oxlint:…]`, `[gate:…]` and
 *   `[test:…]` name a gate that exists, and `quarry:<path>` exists at the
 *   commit in tooling/quarry.json (tooling/gates/docs/refs.mjs);
 * - agent docs keep their line caps, the 32 KiB chain, skill frontmatter and
 *   no line numbers (tooling/gates/docs/agents.mjs), and the AGENTS.md map
 *   is the one `pnpm gates:sync` renders from the manifest.
 */

import { existsSync, globSync, readFileSync } from 'node:fs';
import { extname, join } from 'node:path';
import {
  agentDocProblems,
  isAgentDoc,
  lineNumberIn,
} from '../gates/docs/agents.mjs';
import {
  GATE_REFERENCE,
  QUARRY_REFERENCE,
  gateResolver,
  missingQuarryPaths,
} from '../gates/docs/refs.mjs';
import {
  CODE_FILE,
  unresolvedSymbols,
  workspaceEntries,
} from '../gates/docs/symbols.mjs';
import { mapProblems } from '../gates/checks.mjs';
import { renderOutputs } from '../gates/outputs.mjs';
import { readManifest, rootDirectories } from '../gates/roots.mjs';
import { repoRootOf } from '../guardrails/ratchet.mjs';

const MARKDOWN_SOURCES = [
  'AGENTS.md',
  'CLAUDE.md',
  'README.md',
  'docs',
  '.specs',
  '.claude',
  'prototypes',
];
const CONFIG_SOURCES = ['.ast-grep/rules', '.dependency-cruiser.cjs'];

/** Root files a bare backticked name is checked against. */
const CONTROL_FILES = new Set([
  'AGENTS.md',
  'CLAUDE.md',
  'platform-support.json',
  'tsconfig.strict.json',
  'sgconfig.yml',
  '.jscpd.json',
  '.dependency-cruiser.cjs',
]);

/** Path prefixes a bare path starts with, besides the manifest roots. */
const BARE_PREFIXES = [
  'components',
  'hooks',
  'docs',
  'prototypes',
  '.ast-grep',
  '.claude',
  '.guardrails',
  '.repo-policies',
  '.github',
  '.githooks',
];
const BACKTICKED = /`([^`\n]+)`/g;
const NOT_A_PATH = /\s|[*<>{}$()=|]|\.\.\.|^(?:https?:|\/|~|@|-|\.\.|#)/;
const PACKAGE_REFERENCE =
  /(?<![\w@/.-])(@(?:kiln|game|app)\/[a-z0-9][a-z0-9-]*)(?:#([A-Za-z_$][\w$]*(?:\.[A-Za-z_$][\w$]*)?))?/g;

const repoRoot = repoRootOf(process.argv.slice(2));
const BARE_PATH = barePathPattern();
const ignoredRoots = gitignoredRoots();
const packages = workspaceEntries(repoRoot);
const gateReason = gateResolver(repoRoot);
const deferred = { symbols: [], quarry: [] };

const documents = expand([
  ...MARKDOWN_SOURCES,
  ...rootDirectories(repoRoot),
]).filter((file) => extname(file) === '.md');
const configs = expand(CONFIG_SOURCES);
const messages = toolingSources();

const problems = [
  ...documents.flatMap((file) => check(file, documentLine)),
  ...configs.flatMap((file) => check(file, configLine)),
  ...messages.flatMap((file) => check(file, packageReferences)),
  ...resolveDeferred(),
  ...agentDocProblems(repoRoot, documents.filter(isAgentDoc)),
  ...mapDrift(),
];

if (problems.length > 0) {
  process.stderr.write(
    `Doc reference check failed (${problems.length}):\n\n${problems.join('\n')}\n`,
  );
  process.exitCode = 1;
} else {
  process.stdout.write(
    'Doc reference check passed: every referenced path, symbol, gate and quarry file exists, and the agent docs fit their caps.\n',
  );
}

/** Checks one file's lines, returning a message per broken reference. */
function check(file, extract) {
  const lines = readFileSync(join(repoRoot, file), 'utf8').split('\n');
  return lines.flatMap((text, index) =>
    extract(text, `${file}:${index + 1}`, file).map(
      (reason) =>
        `[AGENT FIX]: ${file}:${index + 1} ${reason} Point it at the current location, or remove the reference if the target is gone.`,
    ),
  );
}

/** Broken references in one Markdown line. */
function documentLine(text, where, file) {
  return [
    ...backtickedPaths(text).map((reference) => brokenReason(reference, where)),
    ...commonReasons(text, where, isAgentDoc(file)),
  ].filter(Boolean);
}

/** Broken references in one guardrail config line. */
function configLine(text, where) {
  return [
    ...barePaths(text).map((reference) => brokenReason(reference, where)),
    ...commonReasons(text, where, true),
  ].filter(Boolean);
}

/** Package symbols, gates and quarry paths; line numbers where they rot. */
function commonReasons(text, where, noLineNumbers) {
  const lineNumber = noLineNumbers ? lineNumberIn(text) : null;
  return [
    ...packageReferences(text, where),
    ...[...text.matchAll(GATE_REFERENCE)].map((match) =>
      suffixed(gateReason(match[1], match[2])),
    ),
    ...[...text.matchAll(QUARRY_REFERENCE)].map((match) =>
      defer('quarry', { where, path: match[1] }),
    ),
    lineNumber &&
      `points at \`${lineNumber}\`, a line number, which the next edit moves. Name the symbol or the file instead.`,
  ].filter(Boolean);
}

/** Unknown packages now; symbols of known ones once the checker runs. */
function packageReferences(text, where) {
  return [...text.matchAll(PACKAGE_REFERENCE)]
    .map(([, name, symbol]) => {
      if (!packages.has(name))
        return `names \`${name}\`, which is not a workspace package (packages/*, games/*, apps/*).`;
      if (symbol === undefined) return null;
      return defer('symbols', {
        where,
        module: packages.get(name),
        symbol,
        label: `${name}#${symbol}`,
      });
    })
    .filter(Boolean);
}

/** Records a reference resolved in one batch at the end; null meanwhile. */
function defer(kind, reference) {
  deferred[kind].push(reference);
  return null;
}

/** A reason sentence, or null. */
function suffixed(reason) {
  return reason && `${reason}.`;
}

/** Resolves every deferred symbol and quarry reference in one pass each. */
function resolveDeferred() {
  const symbolReasons =
    deferred.symbols.length > 0
      ? unresolvedSymbols(repoRoot, deferred.symbols)
      : [];
  const quarryReasons = missingQuarryPaths(
    repoRoot,
    deferred.quarry.map((ref) => ref.path),
  );
  return [
    ...deferred.symbols.map((ref, index) =>
      failure(ref.where, `names \`${ref.label}\`, but `, symbolReasons[index]),
    ),
    ...deferred.quarry.map((ref, index) =>
      failure(
        ref.where,
        `names \`quarry:${ref.path}\`, but `,
        quarryReasons[index],
      ),
    ),
  ].filter(Boolean);
}

/** An [AGENT FIX] line for a deferred reference that did not resolve. */
function failure(where, prefix, reason) {
  if (reason === null) return null;
  return `[AGENT FIX]: ${where} ${prefix}${reason}. Point it at the current symbol or path, or remove the reference.`;
}

/** Explains why a path reference is broken, or returns null when it resolves. */
function brokenReason(reference, where) {
  const [path, anchor] = reference.split('#');
  if (!existsSync(join(repoRoot, path)))
    return `references \`${path}\`, which does not exist.`;
  if (!anchor) return null;
  if (CODE_FILE.test(path))
    return defer('symbols', {
      where,
      module: path,
      symbol: anchor,
      label: reference,
    });
  return null;
}

/** Backticked spans in one Markdown line that name repository paths. */
function backtickedPaths(text) {
  return [...text.matchAll(BACKTICKED)]
    .map((match) => match[1].trim().replace(/^\.\//, ''))
    .filter(isRepositoryPath);
}

/** Bare repository paths in one config line. */
function barePaths(text) {
  return [...text.matchAll(BARE_PATH)].map((match) => match[1]);
}

/** True for a token that names a tracked location rather than code or a rule id. */
function isRepositoryPath(token) {
  if (NOT_A_PATH.test(token)) return false;
  const [first] = token.split('#')[0].split('/');
  if (!token.includes('/')) return CONTROL_FILES.has(first);
  return !ignoredRoots.has(first) && existsSync(join(repoRoot, first));
}

/** Expands directories in a source list to the Markdown or YAML files inside. */
function expand(sources) {
  return sources.flatMap((source) => {
    const full = join(repoRoot, source);
    if (!existsSync(full)) return [];
    if (!/\.(md|ya?ml|cjs)$/.test(source)) return listDocuments(source);
    return [source];
  });
}

/** Lists Markdown and YAML files below a directory, sorted. */
function listDocuments(directory) {
  return globSync(`${directory}/**/*.{md,yml,yaml}`, {
    cwd: repoRoot,
    exclude: ['**/node_modules/**'],
  }).sort();
}

/** Tooling scripts, tests aside, whose messages may name package symbols. */
function toolingSources() {
  return globSync('tooling/**/*.{js,mjs,cjs}', {
    cwd: repoRoot,
    exclude: ['**/node_modules/**', '**/tests/**', '**/*.test.*'],
  }).sort();
}

/** Bare repository paths: a manifest root or a known prefix, then a path. */
function barePathPattern() {
  const prefixes = [...readManifest(repoRoot).roots, ...BARE_PREFIXES]
    .filter((prefix) => extname(prefix) === '')
    .map((prefix) => prefix.replaceAll('.', '\\.'))
    .join('|');
  return new RegExp(
    `(?<![\\w/.-])((?:${prefixes})\\/[\\w@./-]*\\w(?:#[\\w$.]*[\\w$])?)(?![\\w*])`,
    'g',
  );
}

/** Top-level directories `.gitignore` marks as generated, such as `dist/`. */
function gitignoredRoots() {
  const path = join(repoRoot, '.gitignore');
  if (!existsSync(path)) return new Set();
  return new Set(
    readFileSync(path, 'utf8')
      .split('\n')
      .map((line) => /^\/?([\w.-]+)\/$/.exec(line.trim())?.[1])
      .filter(Boolean),
  );
}

/**
 * The AGENTS.md map block is what gates:sync renders from the manifest. A
 * missing block is gates:check's to report (mapProblems).
 */
function mapDrift() {
  const path = join(repoRoot, 'AGENTS.md');
  if (!existsSync(path) || mapProblems(repoRoot).length > 0) return [];
  const [agents] = renderOutputs(repoRoot, readManifest(repoRoot), [
    'AGENTS.md',
  ]);
  if (agents.expected === agents.current) return [];
  return [
    '[AGENT FIX]: the map in AGENTS.md does not match tooling/gates/manifest.json. Run `pnpm gates:sync`; edit the manifest, never the map.',
  ];
}
