#!/usr/bin/env node
/**
 * Guards the wiring of the guardrails themselves.
 *
 * Every gate is only as strong as the path that runs it. This fails when the
 * pre-commit hook or CI stops calling `tooling/verify.sh`, when that script
 * drops a step or gains a flag that rewrites a baseline, when its steps and
 * the budgets in tooling/gates/manifest.json drift apart, when a directory
 * holds code that no manifest root covers, when a package script stops
 * reading the manifest, when CI leaves the Playwright image of the pinned
 * version, when a compiler flag is switched off (in a package tsconfig too),
 * when a shared npm package leaves the pnpm catalog, when an ast-grep rule
 * loses its error severity or its tests, or when the package release
 * cooldown is shortened.
 * `pnpm lint` runs it, and `tooling/lint/lint-config-integrity.mjs` checks
 * that it stays in `pnpm lint`.
 */

import { spawnSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { repoRootOf } from './ratchet.mjs';
import {
  BASE_FLAGS,
  readCatalog,
  workspaceProblems,
} from './wiring-packages.mjs';

/** Commands `tooling/verify.sh` must run; each names its gate. */
const REQUIRED_VERIFY_STEPS = [
  'oxfmt',
  'tsc',
  'tooling/guardrails/tsc-ratchet.mjs',
  'pnpm -s lint',
  'pnpm -s lint:rules',
  'test --skip-snapshot-tests',
  'tooling/guardrails/ast-grep-ratchet.mjs',
  'tooling/guardrails/duplication.mjs',
  'tooling/guardrails/file-size.mjs',
  'tooling/guardrails/unique-exports.mjs',
  'depcruise',
  'tooling/docs/check.mjs',
  'tooling/gates/closure.mjs --check',
  'tooling/gates/roots.mjs',
  'tooling/guardrails/affected-tests.mjs',
  'tooling/guardrails/run-tests.mjs unit',
  'pnpm -s test',
  'pnpm -s golden',
  'pnpm -s build',
  'tooling/build/check-dist.mjs',
  'scripts/fury-asset-inventory.mjs --check',
  'pnpm -s e2e',
  'tooling/guardrails/verify-summary.mjs',
  '.logs/verify.lock',
  'LOCK_EX | LOCK_NB',
];

/** Package scripts and the manifest-reading command each must run. */
const REQUIRED_PACKAGE_SCRIPTS = {
  lint: '$(node tooling/gates/roots.mjs',
  'lint:rules':
    'node --test tooling/lint-rules/*.test.js tooling/gates/tests/*.test.mjs',
  typecheck: 'tsc -b',
  test: 'tooling/guardrails/run-tests.mjs unit',
  e2e: 'tooling/guardrails/run-tests.mjs browser',
  golden: 'tooling/guardrails/run-tests.mjs golden',
};

/** The most the verify step budgets may add up to, in seconds (8 min). */
const MAX_BUDGET_S = 8 * 60;

const MANIFEST = 'tooling/gates/manifest.json';
const CI = '.github/workflows/ci.yml';

/** What CI runs beside `--all --no-browsers`: each engine's specs, the stills. */
const CI_BROWSER_JOBS = [
  'browser: [chromium, firefox, webkit]',
  'pnpm -s e2e --project=${{ matrix.browser }}',
  'pnpm -s vrt',
];
const CODE = /\.(ts|tsx|mts|cts|js|jsx|mjs|cjs)$/;

/** Flags that rewrite a baseline or aim a check elsewhere; none belongs in a gate run. */
const FORBIDDEN_VERIFY_FLAGS = [
  '--root',
  '--init',
  '--tighten',
  '--rename',
  '--update',
  'golden:record',
];

const REQUIRED_COMPILER_FLAGS = {
  'tsconfig.base.json': BASE_FLAGS,
  'tsconfig.json': [
    'strict',
    'noImplicitOverride',
    'noImplicitReturns',
    'noFallthroughCasesInSwitch',
    'noUnusedParameters',
  ],
  'tsconfig.strict.json': ['noUncheckedIndexedAccess', 'erasableSyntaxOnly'],
};

/** Shortest accepted package release cooldown, in minutes (7 days). */
const MIN_RELEASE_AGE = 7 * 24 * 60;

const repoRoot = repoRootOf(process.argv.slice(2));

const problems = [
  ...checkEntryPoints(),
  ...checkVerifyScript(),
  ...checkManifest(),
  ...checkPlaywrightImage(),
  ...checkCompilerFlags(),
  ...checkAstGrepRules(),
  ...checkDependencyRules(),
  ...checkReleaseCooldown(),
  ...workspaceProblems(repoRoot),
];

if (problems.length > 0) {
  process.stderr.write(
    `Guardrail wiring check failed (${problems.length}):\n\n${problems.map((line) => `- ${line}`).join('\n')}\n\n` +
      'Restore the wiring. Each gate catches defects only while something runs it.\n',
  );
  process.exitCode = 1;
} else {
  process.stdout.write(
    'Guardrail wiring check passed: hook and CI run tooling/verify.sh with every step, compiler flags and rule severities intact.\n',
  );
}

/** Reads a repository file, or null when it is absent. */
function read(path) {
  const full = join(repoRoot, path);
  return existsSync(full) ? readFileSync(full, 'utf8') : null;
}

/** Reports `[AGENT FIX]` text for a file that must contain `needle`. */
function requireText(path, needle, why, text = read(path)) {
  if (text?.includes(needle)) return [];
  return [`[AGENT FIX]: ${path} must contain \`${needle}\`: ${why}`];
}

/** The hook, CI and the package scripts must all route through verify.sh. */
function checkEntryPoints() {
  const scripts = JSON.parse(read('package.json') ?? '{}').scripts ?? {};
  const problems = [
    ...requireText(
      '.githooks/pre-commit',
      'tooling/verify.sh --diff',
      'the pre-commit hook runs the fast gate.',
    ),
    ...ciProblems(),
  ];
  if (!scripts.prepare?.includes('core.hooksPath .githooks')) {
    problems.push(
      '[AGENT FIX]: package.json `prepare` must run `git config core.hooksPath .githooks` so every install activates the pre-commit hook.',
    );
  }
  if (scripts.verify !== 'tooling/verify.sh --all') {
    problems.push(
      '[AGENT FIX]: package.json `verify` must be exactly `tooling/verify.sh --all`, the command CI runs.',
    );
  }
  for (const [name, needle] of Object.entries(REQUIRED_PACKAGE_SCRIPTS)) {
    if (scripts[name]?.includes(needle)) continue;
    problems.push(
      `[AGENT FIX]: package.json \`${name}\` must run \`${needle}\`, so it reads its files from ${MANIFEST}.`,
    );
  }
  return problems;
}

/**
 * CI runs the full gate: verify --all, or verify --all --no-browsers beside
 * its own jobs for the browser specs in every engine and the VRT stills.
 */
function ciProblems() {
  const text = ciText();
  if (!text.includes('tooling/verify.sh --all --no-browsers'))
    return requireText(
      CI,
      'tooling/verify.sh --all',
      'CI runs the full gate, which is what catches --no-verify commits.',
      text,
    );
  return CI_BROWSER_JOBS.flatMap((needle) =>
    requireText(
      CI,
      needle,
      'CI runs verify --all --no-browsers, so its own jobs must run the browser specs in each engine and the VRT stills.',
      text,
    ),
  );
}

/** The workflow without its comment lines, which run nothing. */
function ciText() {
  return (read(CI) ?? '')
    .split('\n')
    .filter((line) => !line.trimStart().startsWith('#'))
    .join('\n');
}

/** verify.sh keeps every step and never rewrites a baseline. */
function checkVerifyScript() {
  const text = read('tooling/verify.sh');
  if (text === null)
    return [
      '[AGENT FIX]: tooling/verify.sh is missing; restore it from git history.',
    ];
  const problems = REQUIRED_VERIFY_STEPS.filter(
    (step) => !text.includes(step),
  ).map(
    (step) =>
      `[AGENT FIX]: tooling/verify.sh no longer runs \`${step}\`; restore the step.`,
  );
  for (const flag of FORBIDDEN_VERIFY_FLAGS.filter((flag) =>
    text.includes(flag),
  )) {
    problems.push(
      `[AGENT FIX]: tooling/verify.sh passes \`${flag}\`, which rewrites a baseline or points a check elsewhere. Remove it; tighten baselines by hand and commit them.`,
    );
  }
  if (!text.includes('set -euo pipefail')) {
    problems.push(
      '[AGENT FIX]: tooling/verify.sh must run under `set -euo pipefail` so a failing command cannot be skipped.',
    );
  }
  return problems;
}

/** The manifest's steps are verify's steps, and every code directory is a root. */
function checkManifest() {
  const text = read(MANIFEST);
  if (text === null)
    return [
      `[AGENT FIX]: ${MANIFEST} is missing; restore it from git history.`,
    ];
  const { roots = [], steps = [] } = JSON.parse(text);
  return [
    ...stepProblems(steps, read('tooling/verify.sh') ?? ''),
    ...rootProblems(roots),
  ];
}

/** Steps verify.sh runs or records and steps the manifest budgets must be the same set. */
function stepProblems(steps, verifyText) {
  const run = new Set(
    [...verifyText.matchAll(/^\s*(?:step|skip|record) ([\w-]+)/gm)].map(
      (match) => match[1],
    ),
  );
  const budgeted = new Set(steps.map((step) => step.name));
  const total = steps.reduce((sum, step) => sum + step.budgetS, 0);
  return [
    ...[...run]
      .filter((name) => !budgeted.has(name))
      .map(
        (name) =>
          `[AGENT FIX]: tooling/verify.sh runs step \`${name}\`, which has no {name, budgetS} entry in ${MANIFEST} \`steps\`. Add one.`,
      ),
    ...[...budgeted]
      .filter((name) => !run.has(name))
      .map(
        (name) =>
          `[AGENT FIX]: ${MANIFEST} budgets step \`${name}\`, which tooling/verify.sh does not run. Restore the step, or remove the entry if the gate moved.`,
      ),
    ...steps
      .filter((step) => !(step.budgetS > 0))
      .map(
        (step) =>
          `[AGENT FIX]: ${MANIFEST} step \`${step.name}\` needs a budgetS in seconds above 0.`,
      ),
    ...(total > MAX_BUDGET_S
      ? [
          `[AGENT FIX]: the verify step budgets in ${MANIFEST} add up to ${total} s; the limit is ${MAX_BUDGET_S} s. Make the slow step faster instead of raising budgets.`,
        ]
      : []),
  ];
}

/** Each top-level directory holding code (git ls-files) must be a root. */
function rootProblems(roots) {
  const listed = spawnSync(
    'git',
    ['ls-files', '-z', '--cached', '--others', '--exclude-standard'],
    { cwd: repoRoot, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 },
  );
  if (listed.status !== 0)
    return [
      `[AGENT FIX]: git ls-files failed, so the manifest roots could not be checked: ${listed.stderr.trim()}`,
    ];
  const unrooted = new Map();
  for (const file of listed.stdout.split('\0')) {
    const [directory] = file.split('/');
    if (!file.includes('/') || !CODE.test(file) || roots.includes(directory))
      continue;
    if (!unrooted.has(directory) && existsSync(join(repoRoot, file)))
      unrooted.set(directory, file);
  }
  return [...unrooted].map(
    ([directory, file]) =>
      `[AGENT FIX]: ${directory}/ holds code (${file}) but is not in ${MANIFEST} \`roots\`, so no gate scans it. Add "${directory}" to roots.`,
  );
}

/** Every CI job runs in the Playwright image of the catalog's @playwright/test. */
function checkPlaywrightImage() {
  const version = readCatalog(repoRoot).get('@playwright/test');
  const image = `mcr.microsoft.com/playwright:v${version}-noble`;
  const tags = [
    ...ciText().matchAll(/mcr\.microsoft\.com\/playwright:v\S+/g),
  ].map((match) => match[0]);
  if (tags.length > 0 && tags.every((tag) => tag === image)) return [];
  return [
    `[AGENT FIX]: ${CI} must contain \`${image}\` as the image of every job, the pinned @playwright/test (pnpm-workspace.yaml catalog), so the browsers and the VRT stills match the ones scripts/vrt.sh uses.`,
  ];
}

/** Strictness flags stay on in both TypeScript configs. */
function checkCompilerFlags() {
  return Object.entries(REQUIRED_COMPILER_FLAGS).flatMap(([path, flags]) => {
    const options = JSON.parse(read(path) ?? '{}').compilerOptions ?? {};
    return flags
      .filter((flag) => options[flag] !== true)
      .map(
        (flag) =>
          `[AGENT FIX]: ${path} must set \`"${flag}": true\`. Fix the code the flag reports instead of turning it off.`,
      );
  });
}

/** Each ast-grep rule fails the build and has its own fixture tests. */
function checkAstGrepRules() {
  const directory = join(repoRoot, '.ast-grep', 'rules');
  if (!existsSync(directory))
    return [
      '[AGENT FIX]: .ast-grep/rules is missing; restore it from git history.',
    ];
  return readdirSync(directory)
    .filter((name) => name.endsWith('.yml'))
    .flatMap((name) => {
      const text = readFileSync(join(directory, name), 'utf8');
      const id = /^id:\s*(\S+)/m.exec(text)?.[1] ?? name;
      const problems = [];
      if (!/^severity:\s*error\s*$/m.test(text))
        problems.push(
          `[AGENT FIX]: .ast-grep/rules/${name} must keep \`severity: error\`.`,
        );
      if (!text.includes('[AGENT FIX]:'))
        problems.push(
          `[AGENT FIX]: .ast-grep/rules/${name} needs a message starting \`[AGENT FIX]:\` that names the replacement.`,
        );
      if (read(`.ast-grep/rule-tests/${id}-test.yml`) === null)
        problems.push(
          `[AGENT FIX]: rule \`${id}\` has no .ast-grep/rule-tests/${id}-test.yml with valid and invalid cases.`,
        );
      return problems;
    });
}

/** Every dependency-cruiser rule is an error with a remediation message. */
function checkDependencyRules() {
  const path = join(repoRoot, '.dependency-cruiser.cjs');
  if (!existsSync(path))
    return [
      '[AGENT FIX]: .dependency-cruiser.cjs is missing; restore it from git history.',
    ];
  const config = createRequire(import.meta.url)(path);
  return (config.forbidden ?? [])
    .filter(
      (rule) =>
        rule.severity !== 'error' || !rule.comment?.startsWith('[AGENT FIX]:'),
    )
    .map(
      (rule) =>
        `[AGENT FIX]: .dependency-cruiser.cjs rule \`${rule.name}\` must have severity "error" and a comment starting \`[AGENT FIX]:\`.`,
    );
}

/** pnpm keeps refusing package versions younger than the cooldown. */
function checkReleaseCooldown() {
  const minutes = Number(
    /^minimumReleaseAge:\s*(\d+)/m.exec(
      read('pnpm-workspace.yaml') ?? '',
    )?.[1] ?? 0,
  );
  if (minutes >= MIN_RELEASE_AGE) return [];
  return [
    `[AGENT FIX]: pnpm-workspace.yaml must keep \`minimumReleaseAge\` at ${MIN_RELEASE_AGE} minutes (7 days) or more. Wait for the release to age instead of shortening the cooldown.`,
  ];
}
