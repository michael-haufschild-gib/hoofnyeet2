/**
 * What `pnpm gates:check` holds the manifest to, besides generated files
 * matching it: every package and game folder on disk has a manifest entry,
 * every transitional file carries exactly one layer tag, every tag is one a
 * gate reads, every exemption is well-formed, unexpired and still needed,
 * agent docs exist by their wave, and the verify budgets fit in 8 minutes.
 * Each problem is an `[AGENT FIX]` line.
 */

import { spawnSync } from 'node:child_process';
import {
  existsSync,
  globSync,
  readdirSync,
  readFileSync,
  realpathSync,
} from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { cruise } from 'dependency-cruiser';
import { layeringRules } from './layering.mjs';
import { MAP_MARKERS, SCOPE_NOTE } from './outputs.mjs';
import { underAny } from './roots.mjs';
import {
  AST_GREP_SCOPES,
  FIELD_SCOPES,
  LAYER_TAGS,
  astGrepScope,
  matchesAny,
  scopeGlobs,
  subdirectories,
} from './scopes.mjs';

const MANIFEST = 'tooling/gates/manifest.json';
const AST_GREP = join(
  import.meta.dirname,
  '..',
  '..',
  'node_modules',
  '.bin',
  'ast-grep',
);
const SOURCE = /\.(?:ts|tsx|mts|cts|js|jsx|mjs|cjs)$/;
const MAX_BUDGET_S = 8 * 60;

/** Every package directory has a manifest entry, every entry a directory, deps point down. */
export function packageProblems(root, manifest) {
  const declared = Object.keys(manifest.packages);
  const onDisk = subdirectories(root, 'packages').filter((name) =>
    existsSync(join(root, 'packages', name, 'package.json')),
  );
  return [
    ...onDisk
      .filter((name) => !declared.includes(name))
      .map(
        (name) =>
          `[AGENT FIX]: packages/${name} has no entry in ${MANIFEST} \`packages\`, so no layering rule or tag covers it. Add {layer, tags, deps, npm, dom, agents} for it, then run \`pnpm gates:sync\`.`,
      ),
    ...declared
      .filter((name) => !onDisk.includes(name))
      .map(
        (name) =>
          `[AGENT FIX]: ${MANIFEST} lists package \`${name}\`, but packages/${name}/package.json does not exist. Remove the entry or create the package with \`pnpm kiln new package\`.`,
      ),
    ...declared.flatMap((name) => depProblems(manifest, name)),
  ];
}

/** A package depends only on known packages of a lower layer, never on the testkit. */
function depProblems(manifest, name) {
  const spec = manifest.packages[name];
  return spec.deps.flatMap((dep) => {
    const target = manifest.packages[dep];
    if (!target || dep === 'testkit')
      return [
        `[AGENT FIX]: ${MANIFEST} package \`${name}\` lists dep \`${dep}\`, which is ${target ? 'development code' : 'not a package'}. Remove it.`,
      ];
    if (spec.layer === 'T' || target.layer < spec.layer) return [];
    return [
      `[AGENT FIX]: ${MANIFEST} package \`${name}\` (layer ${spec.layer}) depends on \`${dep}\` (layer ${target.layer}). Depend only on lower layers; move the shared code down.`,
    ];
  });
}

/** Every folder of a game's src/ is a manifest game folder. */
export function gameProblems(root, manifest) {
  return subdirectories(root, 'games').flatMap((game) =>
    subdirectories(root, `games/${game}/src`)
      .filter((folder) => !Object.hasOwn(manifest.games.folders, folder))
      .map(
        (folder) =>
          `[AGENT FIX]: games/${game}/src/${folder} is not a folder in ${MANIFEST} \`games.folders\`, so no tag scopes it. Move its files into sim, rigs, content, save, view, audio or ui.`,
      ),
  );
}

/** Tags are ones a gate reads; tagged globs match files; transitional files carry one layer tag. */
export function tagProblems(root, manifest) {
  const scoped = Object.values(AST_GREP_SCOPES).flatMap((scope) => [
    ...scope.files,
    ...(scope.ignores ?? []),
  ]);
  const known = new Set(
    [...scoped, ...LAYER_TAGS, 'ui'].filter(
      (tag) => !Object.hasOwn(FIELD_SCOPES, tag),
    ),
  );
  const used = [
    ...Object.values(manifest.packages).flatMap((spec) => [
      ...spec.tags,
      ...Object.values(spec.files ?? {}).flat(),
    ]),
    ...Object.values(manifest.games.folders).flatMap((spec) => spec.tags),
    ...Object.keys(manifest.tagged),
  ];
  return [
    ...[...new Set(used)]
      .filter((tag) => !known.has(tag))
      .map(
        (tag) =>
          `[AGENT FIX]: tag \`${tag}\` in ${MANIFEST} is read by no gate (known: ${[...known].sort((left, right) => left.localeCompare(right)).join(', ')}). Fix the spelling or drop it.`,
      ),
    ...Object.entries(manifest.tagged).flatMap(([tag, globs]) =>
      globs
        .filter((glob) => globSync(glob, { cwd: root }).length === 0)
        .map(
          (glob) =>
            `[AGENT FIX]: ${MANIFEST} tags \`${glob}\` as ${tag}, but no file matches. Remove the stale entry (its files moved or were deleted).`,
        ),
    ),
    ...transitionalProblems(root, manifest),
  ];
}

/** Each source file under a transitional directory carries exactly one layer tag. */
function transitionalProblems(root, manifest) {
  const layers = LAYER_TAGS.map((tag) => [
    tag,
    underAny(scopeGlobs(manifest, tag, root).map(asTree)),
  ]);
  const files = manifest.transitional
    .flatMap((dir) => globSync(`${dir}/**/*`, { cwd: root }))
    .filter((path) => SOURCE.test(path));
  return files
    .sort((left, right) => left.localeCompare(right))
    .flatMap((path) => {
      const tags = layers
        .filter(([, pattern]) => pattern.test(path))
        .map(([tag]) => tag);
      if (tags.length === 1) return [];
      const why =
        tags.length === 0
          ? 'carries no layer tag'
          : `carries ${tags.join(' and ')}`;
      return [
        `[AGENT FIX]: ${path} ${why}; every file under ${manifest.transitional.join(', ')} needs exactly one of ${LAYER_TAGS.join(', ')} in ${MANIFEST} \`tagged\`.`,
      ];
    });
}

/** A glob as a tree prefix for underAny: `a/*.ts` stays, `a/**` drops its tail. */
function asTree(glob) {
  return glob.replace(/\/\*\*$/, '');
}

/** Packages whose agent docs are due (manifest wave past `agents`) have them. */
export function agentsProblems(root, manifest) {
  return Object.entries(manifest.packages)
    .filter(
      ([name, spec]) =>
        manifest.wave > spec.agents &&
        !existsSync(join(root, 'packages', name, 'AGENTS.md')),
    )
    .map(
      ([name, spec]) =>
        `[AGENT FIX]: packages/${name}/AGENTS.md was due by wave ${spec.agents} (now ${manifest.wave}). Write it: purpose, API entry points, invariants and the gates that hold them.`,
    );
}

/** Once AGENTS.md exists it holds the map block gates:sync writes. */
export function mapProblems(root) {
  const path = join(root, 'AGENTS.md');
  if (!existsSync(path)) return [];
  const text = readFileSync(path, 'utf8');
  if (MAP_MARKERS.every((marker) => text.includes(marker))) return [];
  return [
    `[AGENT FIX]: AGENTS.md has no map block. Put the lines ${MAP_MARKERS.join(' and ')} where the package map belongs, then run \`pnpm gates:sync\` to fill it from ${MANIFEST}.`,
  ];
}

/** The verify step budgets add up to 8 minutes at most. */
export function budgetProblems(manifest) {
  const total = manifest.steps.reduce((sum, step) => sum + step.budgetS, 0);
  if (total <= MAX_BUDGET_S) return [];
  return [
    `[AGENT FIX]: the verify step budgets in ${MANIFEST} add up to ${total} s; the limit is ${MAX_BUDGET_S} s. Make the slow step faster instead of raising budgets.`,
  ];
}

/** Rule files and AST_GREP_SCOPES name the same rules. */
export function scopeProblems(root) {
  const files = existsSync(join(root, '.ast-grep', 'rules'))
    ? readdirSync(join(root, '.ast-grep', 'rules'))
        .filter((name) => name.endsWith('.yml'))
        .map((name) => name.slice(0, -4))
    : [];
  const scoped = Object.keys(AST_GREP_SCOPES);
  return [
    ...files
      .filter((id) => !scoped.includes(id))
      .map(
        (id) =>
          `[AGENT FIX]: .ast-grep/rules/${id}.yml has no scope in tooling/gates/scopes.mjs AST_GREP_SCOPES, so gates:sync cannot write its files. Add one naming the tags it applies to.`,
      ),
    ...scoped
      .filter((id) => !files.includes(id))
      .map(
        (id) =>
          `[AGENT FIX]: tooling/gates/scopes.mjs scopes rule \`${id}\`, but .ast-grep/rules/${id}.yml does not exist. Restore the rule or drop its scope.`,
      ),
  ];
}

/** Each exemption is well-formed, unexpired, unique, and still needed by its rule. */
export async function exemptionProblems(root, manifest) {
  const layering = layeringRules(root, { ...manifest, exempt: [] });
  const names = new Set(layering.map((entry) => entry.name));
  const problems = manifest.exempt.flatMap((entry, index) =>
    shapeProblems(root, manifest, entry, index, names),
  );
  if (problems.length > 0) return problems;
  const outside = manifest.exempt.filter(
    (entry) => !inRuleScope(root, manifest, entry, layering),
  );
  if (outside.length > 0)
    return outside.map(
      (entry) =>
        `[AGENT FIX]: ${entry.file} is outside the scope of ${entry.rule}, so its exemption exempts nothing; remove it from ${MANIFEST} \`exempt\`.`,
    );
  const astGrep = manifest.exempt.filter((entry) =>
    Object.hasOwn(AST_GREP_SCOPES, entry.rule),
  );
  const depcruise = manifest.exempt.filter((entry) => names.has(entry.rule));
  const needed = [
    ...astGrepMatches(root, astGrep),
    ...(await cruiseMatches(root, layering, depcruise)),
  ];
  return [...astGrep, ...depcruise]
    .filter((entry) => !needed.includes(`${entry.rule}\t${entry.file}`))
    .map(
      (entry) =>
        `[AGENT FIX]: ${entry.file} no longer breaks ${entry.rule}; remove its exemption from ${MANIFEST} \`exempt\` (exemptions only shrink).`,
    );
}

/** True when the exempted file is one its rule scans, exemptions aside. */
function inRuleScope(root, manifest, entry, layering) {
  if (Object.hasOwn(AST_GREP_SCOPES, entry.rule)) {
    const scope = astGrepScope({ ...manifest, exempt: [] }, entry.rule, root);
    return (
      matchesAny(entry.file, scope.files) &&
      !matchesAny(entry.file, scope.ignores)
    );
  }
  const { from } = layering.find((candidate) => candidate.name === entry.rule);
  const hits = (sources) =>
    [sources ?? []]
      .flat()
      .some((source) => new RegExp(source).test(entry.file));
  return hits(from.path ?? '') && !hits(from.pathNot);
}

/** Problems with one exemption entry that need no scan. */
function shapeProblems(root, manifest, entry, index, layeringNames) {
  const label = `${MANIFEST} exempt[${index}] (${entry.rule}, ${entry.file})`;
  const problems = [];
  if (
    !Object.hasOwn(AST_GREP_SCOPES, entry.rule) &&
    !layeringNames.has(entry.rule)
  )
    problems.push(
      `[AGENT FIX]: ${label} names no ast-grep rule or layering rule. Fix the rule id.`,
    );
  if (typeof entry.file !== 'string' || !existsSync(join(root, entry.file)))
    problems.push(
      `[AGENT FIX]: ${label}: the file does not exist. Remove the exemption.`,
    );
  if (
    typeof entry.owner !== 'string' ||
    entry.owner === '' ||
    !Number.isInteger(entry.until)
  )
    problems.push(
      `[AGENT FIX]: ${label} needs an owner (the work package that removes it) and an integer until (its last wave).`,
    );
  else if (manifest.wave > entry.until)
    problems.push(
      `[AGENT FIX]: ${label} expired after wave ${entry.until} (now ${manifest.wave}). ${entry.owner} must fix the file and delete the exemption; never extend until.`,
    );
  if (
    manifest.exempt.findIndex(
      (other) => other.rule === entry.rule && other.file === entry.file,
    ) !== index
  )
    problems.push(
      `[AGENT FIX]: ${label} repeats an earlier exemption. Delete the duplicate.`,
    );
  return problems;
}

/** "rule\tfile" for each exempted file its ast-grep rule still matches, ignores aside. */
function astGrepMatches(root, entries) {
  if (entries.length === 0) return [];
  const rules = [...new Set(entries.map((entry) => entry.rule))].map((id) =>
    unscoped(
      readFileSync(join(root, '.ast-grep', 'rules', `${id}.yml`), 'utf8'),
    ),
  );
  const files = [...new Set(entries.map((entry) => entry.file))];
  const result = spawnSync(
    AST_GREP,
    [
      'scan',
      '--inline-rules',
      rules.join('\n---\n'),
      '--json=stream',
      ...files,
    ],
    { cwd: root, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 },
  );
  if (result.error) throw result.error;
  return result.stdout
    .split('\n')
    .filter((line) => line.startsWith('{'))
    .map((line) => JSON.parse(line))
    .map((match) => `${match.ruleId}\t${match.file}`);
}

/** A rule's YAML without the files, ignores and note gates:sync writes. */
function unscoped(text) {
  return text
    .replace(/^(?:files|ignores):(?: \[\])?\n(?: {2}- .*\n)*/gm, '')
    .replace(`${SCOPE_NOTE}\n`, '');
}

/** "rule\tfile" for each exempted file that still has a dependency its layering rule forbids. */
async function cruiseMatches(root, layering, entries) {
  if (entries.length === 0) return [];
  const { options } = createRequire(import.meta.url)(
    join(root, '.dependency-cruiser.cjs'),
  );
  const { tsConfig: _unused, ...cruiseOptions } = options;
  const forbidden = layering.filter((entry) =>
    entries.some((exempt) => exempt.rule === entry.name),
  );
  const files = [...new Set(entries.map((entry) => entry.file))];
  // The resolver reports real paths; a symlinked root would match nothing.
  const baseDir = realpathSync(root);
  const result = await cruise(files, {
    ...cruiseOptions,
    baseDir,
    maxDepth: 1,
    validate: true,
    ruleSet: { forbidden },
  });
  return result.output.summary.violations.map(
    (violation) => `${violation.rule.name}\t${violation.from}`,
  );
}
