/**
 * What `pnpm gates:list` prints: every gate of the repository with where it
 * applies and the limit it holds, then where code goes and the exemptions.
 * It is the reference for the gates: the verify steps and their budgets, the size caps and where tests and scripts
 * relax them, each oxlint rule with what it reports, each ast-grep rule with
 * its scope, the dependency-cruiser rules, the meta-gates, each package with
 * its layer and purpose, each game folder and transitional path with its
 * tags, and each exemption with its owner and last wave.
 */

import { existsSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import plugin from '../lint-rules/index.js';
import { META_GATES } from './registry.mjs';
import { AST_GREP_SCOPES } from './scopes.mjs';

const pad = (text, width) => text.padEnd(width);

/** The gates:list text for the repository at `root`. */
export function listText(root, manifest) {
  return [
    `Gates at wave ${manifest.wave} (tooling/gates/manifest.json).`,
    ...section(
      'Verify steps (tooling/verify.sh), budget in seconds:',
      manifest.steps.map((step) => `${pad(step.name, 22)} ${step.budgetS}`),
    ),
    ...section(
      'Caps (manifest caps; their floors are in tooling/lint/anti-tamper.mjs):',
      capLines(root, manifest),
    ),
    ...section(
      'oxlint rules (.oxlintrc.json; kiln/* from tooling/lint-rules/index.js):',
      oxlintLines(root),
    ),
    ...section(
      'ast-grep (.ast-grep/rules), scopes from tooling/gates/scopes.mjs:',
      Object.entries(AST_GREP_SCOPES).map(([id, scope]) => {
        const skips = [...(scope.ignores ?? []), ...(scope.except ?? [])];
        return `${pad(id, 30)} ${scope.files.join(', ')}${skips.length > 0 ? ` (not ${skips.join(', ')})` : ''}`;
      }),
    ),
    ...section(
      'dependency-cruiser (.dependency-cruiser.cjs; layering from tooling/gates/layering.mjs):',
      dependencyRules(root),
    ),
    ...section(
      'Meta-gates (cite as [gate:<name>], as the verify steps):',
      Object.entries(META_GATES).map(
        ([name, what]) => `${pad(name, 22)} fails on ${what}`,
      ),
    ),
    ...section('Where code goes:', [
      ...packageLines(root, manifest),
      ...folderLines(manifest),
    ]),
    ...section(
      'Exemptions (rule, file, owner, last wave); each fails gates:check once the wave passes it:',
      manifest.exempt.map(
        (entry) =>
          `${pad(entry.rule, 22)} ${pad(entry.file, 36)} ${pad(entry.owner, 6)} ${entry.until}`,
      ),
    ),
  ].join('\n');
}

/** A blank line, a heading and its lines indented, or nothing when empty. */
function section(heading, lines) {
  return ['', heading, ...(lines.length > 0 ? lines : ['(none)'])].map(
    (line, index) => (index > 1 ? `  ${line}` : line),
  );
}

/** The caps, then each oxlint override with the rules it relaxes. */
function capLines(root, manifest) {
  const gates = {
    fileCodeLines: 'code lines per file (file-size; baseline in .guardrails)',
    functionLines: 'lines per function (oxlint max-lines-per-function)',
    cognitive: 'cognitive complexity per function (kiln/cognitive-complexity)',
    folderFiles: 'source files per folder (folder-structure; tests/ flat)',
    maxLines: 'lines per file (oxlint max-lines)',
  };
  const overrides = readOxlint(root).overrides ?? [];
  return [
    ...Object.entries(manifest.caps).map(
      ([cap, value]) =>
        `${pad(cap, 14)} ${pad(String(value), 4)} ${gates[cap] ?? ''}`,
    ),
    ...overrides.map(
      (override) =>
        `relaxed in ${override.files.join(', ')}: ${Object.entries(
          override.rules ?? {},
        )
          .map(([rule, entry]) => `${rule} ${describeSetting(entry)}`)
          .join(', ')}`,
    ),
  ];
}

/** "off", or the max an override sets. */
function describeSetting(entry) {
  if (!Array.isArray(entry)) return entry;
  return entry[1]?.max === undefined ? entry[0] : `max ${entry[1].max}`;
}

/** Every configured oxlint rule; the kiln/* ones with what they report. */
function oxlintLines(root) {
  return Object.entries(readOxlint(root).rules ?? {}).map(([rule, entry]) => {
    const own = plugin.rules[rule.replace(/^kiln\//, '')];
    const about = rule.startsWith('kiln/') ? own?.meta?.docs?.description : '';
    const setting = describeSetting(entry);
    return `${pad(rule, 34)} ${setting}${about ? `: ${about}` : ''}`;
  });
}

/** .oxlintrc.json of the repository, or an empty config. */
function readOxlint(root) {
  const path = join(root, '.oxlintrc.json');
  return existsSync(path) ? JSON.parse(readFileSync(path, 'utf8')) : {};
}

/** The names of every dependency-cruiser rule. */
function dependencyRules(root) {
  const path = join(root, '.dependency-cruiser.cjs');
  if (!existsSync(path)) return [];
  const { forbidden = [] } = createRequire(import.meta.url)(path);
  return forbidden.map((rule) => rule.name);
}

/** Each package with its layer, what it may import, and its purpose. */
function packageLines(root, manifest) {
  return Object.entries(manifest.packages).map(([name, spec]) => {
    const imports =
      spec.layer === 'T'
        ? 'any package (tests only)'
        : [...spec.deps.map((dep) => `@kiln/${dep}`), ...spec.npm].join(', ') ||
          'nothing';
    const purpose = purposeOf(root, `packages/${name}/src/index.ts`);
    return `${pad(`packages/${name}`, 22)} layer ${spec.layer} (imports ${imports})${purpose ? `: ${purpose}` : ''}`;
  });
}

/** The first sentence of a module's opening TSDoc, without the package name. */
function purposeOf(root, path) {
  const full = join(root, path);
  if (!existsSync(full)) return '';
  const doc = /^\/\*\*([\s\S]*?)\*\//.exec(readFileSync(full, 'utf8'))?.[1];
  const text = (doc ?? '')
    .split('\n')
    .map((line) => line.replace(/^\s*\* ?/, ''))
    .join(' ')
    .replace(/^\s*@[\w/-]+:\s*/, '');
  return /^(.*?)[.:](?:\s|$)/.exec(text.trim())?.[1] ?? text.trim();
}

/** Game folders and transitional paths with their tags. */
function folderLines(manifest) {
  return [
    ...Object.entries(manifest.games.folders).map(
      ([folder, spec]) =>
        `${pad(`games/<g>/src/${folder}`, 22)} game: ${spec.deps ? spec.deps.join(', ') : 'any'} (tags: ${spec.tags.join(', ') || 'none'})`,
    ),
    ...Object.entries(manifest.apps).map(
      ([name, app]) =>
        `apps/${name}/${app.entry} app: @game/${app.game}, Kiln entries, ${app.npm.join(', ')}`,
    ),
    ...Object.entries(manifest.tagged).flatMap(([tag, globs]) =>
      globs.map((glob) => `${pad(glob, 34)} tagged ${tag}`),
    ),
  ];
}
