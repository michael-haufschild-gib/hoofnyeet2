#!/usr/bin/env node
/**
 * Fails when a document or guardrail message points at a repository path that
 * no longer exists.
 *
 * Agents follow these pointers literally: a remediation message naming a moved
 * file sends the fix to the wrong place. Markdown (the root docs and every
 * document under a code root of tooling/gates/manifest.json, such as a
 * package's AGENTS.md) is checked for backticked paths; guardrail configs
 * (`primitives.yaml`, `.ast-grep/rules`, `.dependency-cruiser.cjs`) for bare
 * paths. `primitives.yaml#name` anchors must name a registered primitive.
 */

import { existsSync, globSync, readFileSync } from 'node:fs';
import { extname, join } from 'node:path';
import { readManifest, rootDirectories } from '../tooling/gates/roots.mjs';
import { repoRootOf } from './guardrails/ratchet.mjs';

const MARKDOWN_SOURCES = [
  'AGENTS.md',
  'CLAUDE.md',
  'README.md',
  'docs',
  '.specs',
  '.repo-policies',
  'prototypes',
];
const CONFIG_SOURCES = [
  'primitives.yaml',
  '.ast-grep/rules',
  '.dependency-cruiser.cjs',
];

/** Root files a bare backticked name is checked against. */
const CONTROL_FILES = new Set([
  'AGENTS.md',
  'CLAUDE.md',
  'primitives.yaml',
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
  '.guardrails',
  '.repo-policies',
  '.github',
  '.githooks',
];
const BACKTICKED = /`([^`\n]+)`/g;
const NOT_A_PATH = /\s|[*<>{}$()=|]|\.\.\.|^(?:https?:|\/|~|@|-|\.\.|#)/;

const repoRoot = repoRootOf(process.argv.slice(2));
const BARE_PATH = barePathPattern();
const ignoredRoots = gitignoredRoots();
const primitiveNames = registeredPrimitives();

const problems = [
  ...expand([...MARKDOWN_SOURCES, ...rootDirectories(repoRoot)]).flatMap(
    (file) => check(file, backtickedPaths),
  ),
  ...expand(CONFIG_SOURCES).flatMap((file) => check(file, barePaths)),
];

if (problems.length > 0) {
  process.stderr.write(
    `Doc reference check failed (${problems.length}):\n\n${problems.join('\n')}\n`,
  );
  process.exitCode = 1;
} else {
  process.stdout.write(
    'Doc reference check passed: every referenced path exists.\n',
  );
}

/** Checks one file's references, returning a message per broken one. */
function check(file, extract) {
  const lines = readFileSync(join(repoRoot, file), 'utf8').split('\n');
  return lines.flatMap((text, index) =>
    extract(text)
      .map((reference) => brokenReason(reference))
      .filter(Boolean)
      .map(
        (reason) =>
          `[AGENT FIX]: ${file}:${index + 1} ${reason} Point it at the current location, or remove the reference if the target is gone.`,
      ),
  );
}

/** Explains why a reference is broken, or returns null when it resolves. */
function brokenReason(reference) {
  const [path, anchor] = reference.split('#');
  if (!existsSync(join(repoRoot, path)))
    return `references \`${path}\`, which does not exist.`;
  if (path === 'primitives.yaml' && anchor && !primitiveNames.has(anchor)) {
    return `references \`primitives.yaml#${anchor}\`, but no primitive has that name.`;
  }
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

/** Bare repository paths: a manifest root or a known prefix, then a path. */
function barePathPattern() {
  const prefixes = [...readManifest(repoRoot).roots, ...BARE_PREFIXES]
    .filter((prefix) => extname(prefix) === '')
    .map((prefix) => prefix.replaceAll('.', '\\.'))
    .join('|');
  return new RegExp(
    `(?<![\\w/.-])((?:${prefixes})\\/[\\w@./-]*\\w|primitives\\.yaml(?:#[\\w-]+)?)(?![\\w*])`,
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

/** Names registered in `primitives.yaml`. */
function registeredPrimitives() {
  const path = join(repoRoot, 'primitives.yaml');
  if (!existsSync(path)) return new Set();
  return new Set(
    [
      ...readFileSync(path, 'utf8').matchAll(/^\s*- name:\s*([\w-]+)\s*$/gm),
    ].map((match) => match[1]),
  );
}
