/**
 * The anti-tamper floors of design section 2 that sit beside the oxlint
 * floors of lint-config-integrity.mjs (which runs these): the manifest may
 * tighten a gate, never loosen one.
 *
 * - every rule the custom plugin exports runs at "error", so a new kiln/*
 *   rule cannot ship switched off or as a warning;
 * - manifest `caps` stay at or under the literal floors below;
 * - manifest `generated` globs (files exempt from the size caps) name only
 *   the generated kinds of GENERATED_KINDS, so no manifest edit can exempt
 *   authored code;
 * - tooling/gates/approved-rules.json, the rules and VIEW_RULES values a game
 *   may run under, is pinned by its sha256 here, so adding a value is a
 *   reviewed edit to two files (CODEOWNERS covers tooling/).
 *
 * The manifest and approved-rules checks apply to a repository that has a
 * manifest; fixture trees without one test the other floors.
 */

import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

/** The floor of each manifest cap. A cap may go below its floor, never above. */
export const CAP_FLOORS = {
  fileCodeLines: 350,
  functionLines: 85,
  cognitive: 10,
  folderFiles: 20,
  maxLines: 500,
};

/**
 * Every glob a manifest `generated` entry may be: generated TypeScript and
 * JSON (generated-fresh re-runs their generators), golden and vector JSON
 * (the golden replay and the vector tests recompute them) and the six ratchet
 * baselines (each ratchet's stale check holds them). The manifest may list
 * fewer, never another.
 */
export const GENERATED_KINDS = [
  '**/*.gen.ts',
  '**/*.gen.json',
  'tests/golden/**/*.json',
  'packages/*/tests/golden/**/*.json',
  'games/*/tests/golden/**/*.json',
  'tests/fixtures/*-vectors.json',
  'packages/*/tests/fixtures/*-vectors.json',
  'games/*/tests/fixtures/*-vectors.json',
  '.ast-grep/lint-baseline.json',
  '.guardrails/depcruise-known-violations.json',
  '.guardrails/duplicate-export-names.json',
  '.guardrails/file-size-allowlist.json',
  '.guardrails/jscpd-baseline.json',
  '.guardrails/tsc-strict-baseline.json',
];

/** sha256 of tooling/gates/approved-rules.json as reviewed. */
const APPROVED_RULES_SHA256 =
  'a8a31d0cafcf1e8ee8c040134072cad40ce1024732f49517e22fa9c4242d5185';

const APPROVED = 'tooling/gates/approved-rules.json';
const MANIFEST = 'tooling/gates/manifest.json';

/** Every anti-tamper problem of the repository at `root`. */
export async function antiTamperProblems(root, oxlintConfig) {
  return [
    ...(await pluginRuleProblems(root, oxlintConfig)),
    ...capProblems(root),
    ...generatedKindProblems(root),
    ...approvedRulesProblems(root),
  ];
}

/** Each rule a loaded plugin exports is configured at "error". */
async function pluginRuleProblems(root, config) {
  const paths = (config.jsPlugins ?? []).filter((path) =>
    existsSync(join(root, path)),
  );
  const plugins = await Promise.all(
    paths.map((path) => import(pathToFileURL(join(root, path)).href)),
  );
  return plugins.flatMap(({ default: plugin }, index) =>
    Object.keys(plugin.rules ?? {})
      .map((name) => `${plugin.meta?.name ?? 'kiln'}/${name}`)
      .filter((key) => severityOf(config.rules?.[key]) !== 'error')
      .map((key) => offRuleProblem(key, paths[index], config.rules?.[key])),
  );
}

/** The severity of `"error"` or `["error", options]`. */
function severityOf(entry) {
  return Array.isArray(entry) ? entry[0] : entry;
}

/** A custom rule that is missing or below "error". */
function offRuleProblem(key, path, entry) {
  const state =
    entry === undefined ? 'not configured' : `set to "${severityOf(entry)}"`;
  return `[AGENT FIX]: \`${key}\` is exported by ${path} but ${state} in .oxlintrc.json. Every custom rule runs at "error"; add it there and to EXPECTED_RULES in tooling/lint/lint-config-integrity.mjs.`;
}

/** Manifest caps exist and stay at or under their floors. */
function capProblems(root) {
  const path = join(root, MANIFEST);
  if (!existsSync(path)) return [];
  const caps = JSON.parse(readFileSync(path, 'utf8')).caps ?? {};
  return Object.entries(CAP_FLOORS)
    .filter(
      ([cap, floor]) => !(Number.isInteger(caps[cap]) && caps[cap] <= floor),
    )
    .map(
      ([cap, floor]) =>
        `[AGENT FIX]: ${MANIFEST} caps.${cap} is ${caps[cap] ?? 'missing'}; it must be an integer at or under its floor ${floor}. Split the code that failed instead of raising the cap.`,
    );
}

/** Every manifest `generated` glob is one of GENERATED_KINDS. */
function generatedKindProblems(root) {
  const path = join(root, MANIFEST);
  if (!existsSync(path)) return [];
  const generated = JSON.parse(readFileSync(path, 'utf8')).generated ?? [];
  return generated
    .filter((glob) => !GENERATED_KINDS.includes(glob))
    .map(
      (glob) =>
        `[AGENT FIX]: ${MANIFEST} \`generated\` lists \`${glob}\`, which is not a generated kind (GENERATED_KINDS in tooling/lint/anti-tamper.mjs). Generated files skip the size caps, so only those kinds may be listed. Remove the glob and keep authored code under the caps; name a generated file *.gen.ts or *.gen.json and register its generator.`,
    );
}

/** approved-rules.json matches its pin and lists well-formed values. */
function approvedRulesProblems(root) {
  if (!existsSync(join(root, MANIFEST))) return [];
  const path = join(root, APPROVED);
  if (!existsSync(path))
    return [
      `[AGENT FIX]: ${APPROVED} is missing; restore it from git history. golden:update and vrt:update read the approved rules values from it.`,
    ];
  const text = readFileSync(path, 'utf8');
  const sha = createHash('sha256').update(text).digest('hex');
  const problems = shapeProblems(JSON.parse(text));
  if (sha !== APPROVED_RULES_SHA256)
    problems.push(
      `[AGENT FIX]: ${APPROVED} has sha256 ${sha}, but tooling/lint/anti-tamper.mjs pins ${APPROVED_RULES_SHA256}. Revert the edit: a rules or VIEW_RULES value is approved in the plan before its work package starts, and the reviewed commit that lists it updates the pin too.`,
    );
  return problems;
}

/** Per game, `rules` and `viewRules` list {value, wp, reason}, values rising from 1. */
function shapeProblems(approved) {
  return Object.entries(approved.games ?? {}).flatMap(([game, lists]) =>
    ['rules', 'viewRules'].flatMap((list) => {
      const entries = lists[list] ?? [];
      const valid = entries.every(
        (entry, index) =>
          entry.value === index + 1 &&
          typeof entry.wp === 'string' &&
          entry.wp !== '' &&
          typeof entry.reason === 'string' &&
          entry.reason !== '',
      );
      if (valid && entries.length > 0) return [];
      return [
        `[AGENT FIX]: ${APPROVED} games.${game}.${list} must list {value, wp, reason} entries with values 1, 2, 3, … in order, each naming its work package and reason.`,
      ];
    }),
  );
}
