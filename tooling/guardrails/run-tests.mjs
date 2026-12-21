#!/usr/bin/env node
/**
 * Runs the manifest's test sets; `pnpm test`, `pnpm e2e`, `pnpm golden` and
 * tooling/verify.sh call it.
 *
 *   run-tests.mjs unit [--list] [file...] [--flag=value...]
 *     node:test through tsx: the given files, else every `tests.unit` file
 *     under the code roots. --list prints the files instead.
 *   run-tests.mjs browser [--affected] [playwright args...]
 *     Playwright. --affected runs only the `tests.browser` specs that the
 *     working-tree changes (VERIFY_BASE...HEAD when set) reach, and every spec
 *     once a change reaches the app, its build or public/.
 *   run-tests.mjs golden
 *     `node --import tsx <runner> check` for each `tests.golden` runner;
 *     every runner runs, and any failure fails the run.
 */

import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import {
  browserSpecs,
  goldenRunners,
  unitTests,
  webEntry,
} from '../gates/roots.mjs';
import { affectedTests } from './affected-tests.mjs';
import { argsWithoutRoot, repoRootOf } from './ratchet.mjs';

/** Modules whose reach puts every browser spec in play. */
const BUILD_ENTRIES = [
  'tooling/build/player.mjs',
  'vite.config.ts',
  'playwright.config.ts',
];

/** Build inputs that are not modules. */
const BUILD_FILES =
  /^(public\/|assets\/lettering\/|apps\/web\/(src\/|package\.json$|tsconfig\.json$)|index\.html$|package\.json$|pnpm-(lock|workspace)\.yaml$)/;

const argv = process.argv.slice(2);
const root = repoRootOf(argv);
const [mode = 'unit', ...args] = argsWithoutRoot(argv).filter(
  (arg) => arg !== '--',
);
const modes = { unit, browser, golden };
if (!Object.hasOwn(modes, mode)) {
  process.stderr.write(
    `[AGENT FIX]: unknown mode \`${mode}\`; use unit, browser or golden.\n`,
  );
  process.exit(2);
}
process.exitCode = await modes[mode](args);

/** Runs node:test files; the given ones or every unit test. */
function unit(options) {
  const given = options.filter((arg) => !arg.startsWith('-'));
  const flags = options.filter(
    (arg) => arg.startsWith('-') && arg !== '--list',
  );
  const files = given.length > 0 ? given : unitTests(root);
  if (files.length === 0) {
    process.stderr.write(
      '[AGENT FIX]: no unit tests match tests.unit in tooling/gates/manifest.json; a test run that finds nothing proves nothing. Restore the tests or the pattern.\n',
    );
    return 1;
  }
  if (options.includes('--list')) {
    process.stdout.write(files.map((file) => `${file}\n`).join(''));
    return 0;
  }
  return run(join(root, 'node_modules', '.bin', 'tsx'), [
    '--test',
    ...flags,
    ...files,
  ]);
}

/** Runs Playwright, narrowed to the affected specs with --affected. */
async function browser(options) {
  const playwright = join(root, 'node_modules', '.bin', 'playwright');
  if (!options.includes('--affected'))
    return run(playwright, ['test', ...options]);
  const specs = await affectedSpecs(changedFiles());
  if (specs.length === 0) {
    process.stdout.write('No browser spec is affected by the changes.\n');
    return 0;
  }
  const rest = options.filter((arg) => arg !== '--affected');
  // Specs first: a variadic option such as --project would swallow them.
  return run(playwright, ['test', '--pass-with-no-tests', ...specs, ...rest]);
}

/** Every spec once a change reaches the build, else the specs it reaches. */
async function affectedSpecs(changed) {
  const specs = browserSpecs(root);
  const entries = [webEntry(root), ...BUILD_ENTRIES].filter((file) =>
    existsSync(join(root, file)),
  );
  const build =
    changed.some((file) => BUILD_FILES.test(file)) ||
    (await affectedTests(root, changed, entries)).length > 0;
  return build ? specs : affectedTests(root, changed, specs);
}

/** Changed and untracked paths, as tooling/verify.sh --diff sees them. */
function changedFiles() {
  const git = (...gitArgs) => {
    const listed = spawnSync('git', gitArgs, { cwd: root, encoding: 'utf8' });
    if (listed.status !== 0)
      throw new Error(`git ${gitArgs.join(' ')} failed: ${listed.stderr}`);
    return listed.stdout.split('\n').filter(Boolean);
  };
  const base = process.env.VERIFY_BASE;
  if (base) return git('diff', '--name-only', `${base}...HEAD`);
  return [
    ...git('diff', '--name-only', 'HEAD'),
    ...git('ls-files', '--others', '--exclude-standard'),
  ];
}

/** Runs every golden runner's check; fails if any runner fails. */
function golden() {
  const runners = goldenRunners(root);
  if (runners.length === 0) {
    process.stderr.write(
      '[AGENT FIX]: tests.golden in tooling/gates/manifest.json names no existing golden runner, so no replay was checked. Point it at the runners.\n',
    );
    return 1;
  }
  const failed = runners.filter(
    (runner) =>
      run(process.execPath, ['--import', 'tsx', runner, 'check']) !== 0,
  );
  if (failed.length > 0) {
    process.stderr.write(`Golden check failed in: ${failed.join(', ')}\n`);
    return 1;
  }
  return 0;
}

/** Runs a command in the repository with inherited stdio; returns its exit code. */
function run(command, commandArgs) {
  const result = spawnSync(command, commandArgs, {
    cwd: root,
    stdio: 'inherit',
  });
  if (result.error) throw result.error;
  return result.status ?? 1;
}
