/**
 * Tests for the guardrail scripts (scripts/guardrails/, scripts/lint/,
 * scripts/check-doc-refs.mjs, tooling/gates/roots.mjs) and scripts/verify.sh.
 *
 * A ratchet only matters when it fails, so these pin that each one rejects a
 * new violation, tolerates recorded debt, demands tightening once debt is
 * paid, and that neither --tighten nor --init can admit a new violation; that
 * roots and test sets come from tooling/gates/manifest.json; and that verify
 * runs every step and reports every failure. Fixtures are temporary
 * repositories (`dir`) holding the real manifest.
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import * as fs from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import * as ratchet from '../scripts/guardrails/ratchet.mjs';
import { codeRoots, unitTests } from '../tooling/gates/roots.mjs';
import { cruise } from 'dependency-cruiser';
import * as support from './test-support.js';

const repoRoot = join(import.meta.dirname, '..');
const ALLOWLIST = '.guardrails/file-size-allowlist.json';
const ENTRY = '[{"file": "lib/big.ts", "lines": 360}]';
const MANIFEST = 'tooling/gates/manifest.json';
const STUB = '#!/bin/sh\n[ "$2" != lint ] || { echo planted lint; exit 1; }\n';
const counts = (entries) => new Map(Object.entries(entries));
const read = (path) => fs.readFileSync(path, 'utf8');

/** Writes a file below the fixture root, creating its folders. */
function put(dir, path, text) {
  fs.mkdirSync(dirname(join(dir, path)), { recursive: true });
  fs.writeFileSync(join(dir, path), text);
}

/** Copies repository files or folders into a fixture root. */
function copy(dir, ...paths) {
  for (const path of paths)
    fs.cpSync(join(repoRoot, path), join(dir, path), { recursive: true });
}

/** Rewrites one fixture file through `change`. */
function rewrite(dir, path, change) {
  put(dir, path, change(read(join(dir, path))));
}

/** Runs `check` in a temporary repository holding the real manifest. */
function withRepo(check) {
  return support.withTempDirectory((dir) => {
    copy(dir, MANIFEST);
    return check(dir);
  });
}

/** Runs a repository script with `--root` aimed at a fixture. */
function run(path, dir, ...args) {
  return support.runScript(join(repoRoot, path), ['--root', dir, ...args]);
}

/** Source text with `count` code lines, each its own declaration. */
function codeLines(count) {
  const line = (_, i) => `export const v${i} = ${i};\n`;
  return Array.from({ length: count }, line).join('');
}

/** Runs the file-size gate against a fixture root. */
function checkSize(dir, ...flags) {
  return run('scripts/guardrails/file-size.mjs', dir, ...flags);
}

/** A fixture with lib/big.ts at `lines` code lines, allowlisted at 360. */
function allowlisted(dir, lines) {
  put(dir, ALLOWLIST, ENTRY);
  put(dir, 'lib/big.ts', codeLines(lines));
}

void test('a count above its ceiling is a regression while a count equal to it passes', () => {
  const current = counts({ 'rule\ta.ts': 2, 'rule\tb.ts': 1 });
  const baseline = counts({ 'rule\ta.ts': 2 });
  const { regressions, stale } = ratchet.compareCounts(current, baseline, 0);
  assert.deepEqual(regressions, [{ key: 'rule\tb.ts', count: 1, ceiling: 0 }]);
  assert.deepEqual(stale, []);
});

void test('a baselined count that dropped or vanished is reported stale so the baseline must shrink', () => {
  const baseline = counts({ 'a.ts': 5, 'gone.ts': 3 });
  const { stale } = ratchet.compareCounts(counts({ 'a.ts': 4 }), baseline, 0);
  assert.deepEqual(stale, [
    { key: 'a.ts', count: 4, ceiling: 5 },
    { key: 'gone.ts', count: 0, ceiling: 3 },
  ]);
});

void test('tightening lowers ceilings and drops paid-off keys but never adds a key or raises a ceiling', () => {
  const baseline = counts({ 'a.ts': 400, 'b.ts': 380, 'c.ts': 360 });
  const current = counts({ 'a.ts': 390, 'b.ts': 340, 'c.ts': 999, x: 500 });
  const tightened = [...ratchet.tightenCounts(current, baseline, 350)];
  assert.deepEqual(tightened, Object.entries({ 'a.ts': 390, 'c.ts': 360 }));
});

void test('the first snapshot records only the keys whose count exceeds the default ceiling', () => {
  const current = counts({ 'small.ts': 350, 'large.ts': 351 });
  const snapshot = [...ratchet.snapshotCounts(current, 350)];
  assert.deepEqual(snapshot, [['large.ts', 351]]);
});

void test('a new file over 350 code lines fails and the message tells the agent to split it', () => {
  withRepo((dir) => {
    put(dir, 'lib/big.ts', codeLines(351));
    const result = checkSize(dir);
    assert.equal(result.code, 1);
    for (const pattern of [
      /\[AGENT FIX\]: lib\/big\.ts has 351 code lines; the ceiling is 350\./,
      /Split it along a responsibility boundary/,
    ])
      assert.match(result.output, pattern);
  });
});

void test('comments, TSDoc and blank lines do not count toward the code-line limit of a file', () => {
  withRepo((dir) => {
    const docs = '/**\n * Explains the module.\n */\n// note\n\n'.repeat(40);
    put(dir, 'lib/documented.ts', docs + codeLines(350));
    assert.equal(checkSize(dir).code, 0);
  });
});

void test('an allowlisted file may not grow past its recorded size, not even by one line', () => {
  withRepo((dir) => {
    allowlisted(dir, 361);
    const result = checkSize(dir);
    assert.equal(result.code, 1);
    assert.match(result.output, /361 code lines; the ceiling is 360 \(allow/);
  });
});

void test('a file that shrank below its allowlisted size fails until --tighten lowers the ceiling', () => {
  withRepo((dir) => {
    allowlisted(dir, 355);
    const stale = checkSize(dir);
    assert.equal(stale.code, 1);
    assert.match(stale.output, /lib\/big\.ts: baseline 360, now 355/);
    assert.match(stale.output, /--tighten/);
    assert.equal(checkSize(dir, '--tighten').code, 0);
    const allowlist = JSON.parse(read(join(dir, ALLOWLIST)));
    assert.deepEqual(allowlist, [{ file: 'lib/big.ts', lines: 355 }]);
    assert.equal(checkSize(dir).code, 0);
  });
});

void test('tighten refuses to run while a file exceeds its ceiling, so it cannot absorb growth', () => {
  withRepo((dir) => {
    allowlisted(dir, 370);
    assert.equal(checkSize(dir, '--tighten').code, 1);
    assert.equal(read(join(dir, ALLOWLIST)), ENTRY);
  });
});

void test('init refuses to overwrite an existing baseline so a snapshot cannot re-admit violations', () => {
  withRepo((dir) => {
    put(dir, ALLOWLIST, '[]');
    put(dir, 'lib/big.ts', codeLines(400));
    const result = checkSize(dir, '--init');
    assert.equal(result.code, 1);
    const refusal = /already exists\. --init only creates a baseline/;
    assert.match(result.output, refusal);
    assert.equal(read(join(dir, ALLOWLIST)), '[]');
  });
});

void test('a backticked path to a missing file in agent docs, a package AGENTS.md too, names the line', () => {
  withRepo((dir) => {
    put(dir, 'lib/kept.ts', '');
    put(dir, 'AGENTS.md', 'Read `lib/kept.ts`.\nThen `lib/gone.ts`.\n');
    put(dir, 'packages/x/AGENTS.md', 'See `lib/lost.ts`.\n');
    const result = run('scripts/check-doc-refs.mjs', dir);
    assert.equal(result.code, 1);
    for (const pattern of [
      /\[AGENT FIX\]: AGENTS\.md:2 references `lib\/gone\.ts`, which does not/,
      /packages\/x\/AGENTS\.md:1 references `lib\/lost\.ts`/,
    ])
      assert.match(result.output, pattern);
    assert.equal(/ AGENTS\.md:1/.test(result.output), false);
  });
});

void test('rule ids, commands and gitignored build output in backticks are not taken for paths', () => {
  withRepo((dir) => {
    put(dir, 'lib/kept.ts', '');
    put(dir, '.gitignore', '/dist/\n');
    put(dir, 'dist/.keep', '');
    const spans = '`hoof/require-tsdoc`, `pnpm lint`, `dist/index.html`';
    put(dir, 'AGENTS.md', `${spans}, \`lib/*.ts\`\n`);
    assert.equal(run('scripts/check-doc-refs.mjs', dir).code, 0);
  });
});

void test('a primitives anchor in a rule message must name a registered primitive', () => {
  withRepo((dir) => {
    put(dir, 'primitives.yaml', 'primitives:\n  - name: seeded-random\n');
    const rules = '.ast-grep/rules';
    put(dir, `${rules}/a.yml`, 'message: see primitives.yaml#seeded-random\n');
    put(dir, `${rules}/b.yml`, 'message: see primitives.yaml#missing\n');
    const result = run('scripts/check-doc-refs.mjs', dir);
    assert.equal(result.code, 1);
    assert.match(
      result.output,
      /b\.yml:1 references `primitives\.yaml#missing`, but no primitive has/,
    );
    assert.equal(/a\.yml/.test(result.output), false);
  });
});

void test('roots and unit tests come from the manifest, and packages and games count once they exist', () => {
  withRepo((dir) => {
    const tests = ['packages/x/tests/c.test.ts', 'tests/a.test.ts'];
    const other = ['tests/support/b.ts', 'packages/x/src/d.test-data.ts'];
    for (const path of [...tests, ...other]) put(dir, path, '');
    assert.deepEqual(codeRoots(dir), ['packages', 'tests', 'tooling']);
    assert.deepEqual(unitTests(dir), tests);
  });
});

void test('a change to a package source selects the package test that imports it and no other test', () => {
  withRepo((dir) => {
    put(dir, 'packages/x/src/thing.ts', 'export const thing = 1;\n');
    put(dir, 'packages/x/tests/thing.test.ts', "import '../src/thing.ts';\n");
    put(dir, 'tests/other.test.ts', 'export const other = 2;\n');
    const affected = (...files) =>
      run('scripts/guardrails/affected-tests.mjs', dir, ...files).output;
    const thing = affected('packages/x/src/thing.ts');
    assert.equal(thing, 'packages/x/tests/thing.test.ts\n');
    const other = affected('tests/other.test.ts', 'README.md');
    assert.equal(other, 'tests/other.test.ts\n');
  });
});

/** Fixture verify.sh with stub tools; `pnpm -s lint` and duplication fail. */
function stubRepo(dir) {
  const summary = 'scripts/guardrails/verify-summary.mjs';
  copy(dir, 'scripts/verify.sh', 'tooling/gates/roots.mjs', summary);
  const dup = "console.error('planted dup');\nprocess.exitCode = 1;\n";
  put(dir, 'scripts/guardrails/duplication.mjs', dup);
  const verify = read(join(repoRoot, 'scripts/verify.sh'));
  for (const [, path] of verify.matchAll(/node (\S+\.mjs)/g))
    if (!fs.existsSync(join(dir, path))) put(dir, path, '');
  for (const bin of ['tsc', 'oxfmt', 'ast-grep', 'depcruise', 'pnpm']) {
    put(dir, `node_modules/.bin/${bin}`, STUB);
    fs.chmodSync(join(dir, 'node_modules/.bin', bin), 0o755);
  }
  const PATH = `${join(dir, 'node_modules/.bin')}:${process.env.PATH}`;
  const env = { ...process.env, PATH };
  const args = [join(dir, 'scripts/verify.sh'), '--all'];
  return () => spawnSync('bash', args, { encoding: 'utf8', env });
}

void test('verify --all runs every step past two planted failures, lists both and writes the summary', () => {
  withRepo((dir) => {
    const result = stubRepo(dir)();
    const { steps } = JSON.parse(read(join(repoRoot, MANIFEST)));
    assert.equal(result.status, 1, result.stdout);
    const total = `2 of ${steps.length} steps failed (lint, duplication)`;
    assert.equal(result.stdout.includes(total), true, result.stdout);
    assert.match(result.stdout, /planted dup/);
    const json = read(join(dir, '.logs/latest/verify-summary.json'));
    const summary = JSON.parse(json);
    assert.deepEqual(summary.failed, ['lint', 'duplication']);
    const names = (list) => list.map((step) => step.name).sort();
    assert.deepEqual(names(summary.steps), names(steps));
    const lint = summary.steps.find((step) => step.name === 'lint');
    assert.match(lint.tail, /planted lint/);
  });
});

void test('verify --all refuses to start while another full run holds the lock and runs no step', () => {
  withRepo((dir) => {
    const verify = stubRepo(dir);
    fs.mkdirSync(join(dir, '.logs'));
    fs.symlinkSync(`${process.pid} run-b`, join(dir, '.logs/verify.lock'));
    const result = verify();
    assert.equal(result.status, 1);
    assert.match(result.stdout, /run-b \(pid \d+\) holds \.logs\/verify\.lock/);
    assert.equal(/format/.test(result.stdout), false);
  });
});

/** Runs the wiring check on a fixture git repo of the real wiring, changed. */
function wiringAfter(change) {
  return support.withTempDirectory((dir) => {
    copy(dir, 'package.json', 'pnpm-workspace.yaml', '.dependency-cruiser.cjs');
    copy(dir, 'tsconfig.json', 'tsconfig.strict.json', '.githooks', MANIFEST);
    copy(dir, '.github/workflows', '.ast-grep', 'scripts/verify.sh');
    execFileSync('git', ['init', '-q'], { cwd: dir });
    change(dir);
    return run('scripts/guardrails/check-wiring.mjs', dir);
  });
}

void test('the shipped hook, CI workflow, verify script and compiler flags pass the wiring check', () => {
  const result = wiringAfter(() => {});
  assert.equal(result.code, 0, result.output);
});

void test('dropping a verify step, adding a baseline-rewriting flag or unhooking CI fails the wiring check', () => {
  const result = wiringAfter((dir) => {
    const step = 'step duplication node scripts/guardrails/duplication.mjs';
    rewrite(dir, 'scripts/verify.sh', (text) =>
      text
        .replaceAll(step, 'true')
        .replace('file-size.mjs\n', 'file-size.mjs --tighten\n'),
    );
    rewrite(dir, '.github/workflows/ci.yml', (text) =>
      text.replace('scripts/verify.sh --all', 'pnpm test'),
    );
  });
  assert.equal(result.code, 1);
  for (const pattern of [
    /no longer runs `scripts\/guardrails\/duplication\.mjs`/,
    /passes `--tighten`/,
    /ci\.yml must contain `scripts\/verify\.sh --all`/,
  ])
    assert.match(result.output, pattern);
});

void test('a verify step without a budget, unrooted code or a CI image off the pin fails the wiring check', () => {
  const result = wiringAfter((dir) => {
    rewrite(dir, MANIFEST, (text) => {
      const manifest = JSON.parse(text);
      manifest.steps = manifest.steps.filter((step) => step.name !== 'vrt');
      return JSON.stringify(manifest);
    });
    rewrite(dir, '.github/workflows/ci.yml', (text) =>
      text.replace(/playwright:v[\d.]+/, 'playwright:v1.0.0'),
    );
    put(dir, 'engine/x.ts', '');
  });
  assert.equal(result.code, 1);
  for (const pattern of [
    /runs step `vrt`, which has no \{name, budgetS\}/,
    /engine\/ holds code \(engine\/x\.ts\)/,
    /must contain `mcr\.microsoft\.com\/playwright:v/,
  ])
    assert.match(result.output, pattern);
});

void test('switching off a strict compiler flag or shortening the release cooldown fails the wiring check', () => {
  const result = wiringAfter((dir) => {
    rewrite(dir, 'tsconfig.strict.json', (text) =>
      text.replace('"erasableSyntaxOnly": true', '"erasableSyntaxOnly": false'),
    );
    rewrite(dir, 'pnpm-workspace.yaml', (text) =>
      text.replace(/minimumReleaseAge: \d+/, 'minimumReleaseAge: 60'),
    );
  });
  assert.equal(result.code, 1);
  for (const pattern of [
    /tsconfig\.strict\.json must set `"erasableSyntaxOnly": true`/,
    /minimumReleaseAge` at 10080 minutes/,
  ])
    assert.match(result.output, pattern);
});

void test('a manifest that drops a floor root from its roots fails the lint integrity check', () => {
  withRepo((dir) => {
    copy(dir, '.oxlintrc.json', 'package.json');
    rewrite(dir, MANIFEST, (text) => text.replace('"lib",', ''));
    const result = run('scripts/lint/lint-config-integrity.mjs', dir);
    assert.equal(result.code, 1);
    assert.match(result.output, /no longer lists `lib` in `roots`/);
  });
});

void test('the documentation rules exempt a package tests folder by its path, not any folder named tests', () => {
  const lint = (name) =>
    support.lintFixture({ [name]: 'export const a = 1;\n' });
  const tsdoc = (name) => support.diagnosticsFor(lint(name), 'require-tsdoc');
  assert.equal(tsdoc('packages/x/tests/helper.ts').length, 0);
  assert.equal(tsdoc('lib/tests/helper.ts').length, 1);
});

/** Cruises one real module under a single boundary rule re-aimed at it. */
async function ruleNamesFiredBy(ruleName, source) {
  const config = join(repoRoot, '.dependency-cruiser.cjs');
  const { forbidden, options } = createRequire(import.meta.url)(config);
  const rule = forbidden.find((candidate) => candidate.name === ruleName);
  const { tsConfig: _unused, ...cruiseOptions } = options;
  const from = { path: `^${source.replaceAll('.', '\\.')}$` };
  const result = await cruise([source], {
    ...cruiseOptions,
    baseDir: repoRoot,
    validate: true,
    ruleSet: { forbidden: [{ ...rule, from }] },
  });
  const { violations } = result.output.summary;
  return [...new Set(violations.map((violation) => violation.rule.name))];
}

void test('the package boundary rules match pnpm install paths, so pixi or react imports are caught', async () => {
  const atlas = 'lib/game/renderer/atlas.ts';
  const fired = await ruleNamesFiredBy('headless-simulation', atlas);
  assert.deepEqual(fired, ['headless-simulation']);
  const app = 'app/fury/fury-app.tsx';
  const react = await ruleNamesFiredBy('lib-is-framework-free', app);
  assert.deepEqual(react, ['lib-is-framework-free']);
});
