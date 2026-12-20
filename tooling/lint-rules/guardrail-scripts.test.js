/**
 * Tests for the guardrail scripts (tooling/guardrails/, tooling/lint/,
 * tooling/docs/check.mjs, tooling/gates/roots.mjs); tooling/verify.sh has
 * its own in tooling/gates/tests/verify.test.mjs.
 *
 * A ratchet only matters when it fails, so these pin that each one rejects a
 * new violation, tolerates recorded debt, demands tightening once debt is
 * paid, and that neither --tighten nor --init can admit a new violation; that
 * roots and test sets come from tooling/gates/manifest.json; and that the
 * wiring check catches each way of unhooking a gate. Fixtures are temporary
 * repositories (`dir`) holding the real manifest.
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import * as fs from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import * as ratchet from '../guardrails/ratchet.mjs';
import { codeRoots, unitTests } from '../gates/roots.mjs';
import { cruise } from 'dependency-cruiser';
import * as support from './test-support.js';

const repoRoot = join(import.meta.dirname, '..', '..');
const ALLOWLIST = '.guardrails/file-size-allowlist.json';
const ENTRY = '[{"file": "lib/big.ts", "lines": 360}]';
const MANIFEST = 'tooling/gates/manifest.json';
const counts = (entries) => new Map(Object.entries(entries));
const read = (path) => fs.readFileSync(path, 'utf8');

const { put, copy } = support;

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
  return run('tooling/guardrails/file-size.mjs', dir, ...flags);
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
    const result = run('tooling/docs/check.mjs', dir);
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
    const spans = '`kiln/require-tsdoc`, `pnpm lint`, `dist/index.html`';
    put(dir, 'AGENTS.md', `${spans}, \`lib/*.ts\`\n`);
    assert.equal(run('tooling/docs/check.mjs', dir).code, 0);
  });
});

void test('a symbol anchor in a rule message must name an export of that file', () => {
  withRepo((dir) => {
    put(
      dir,
      'lib/random.ts',
      'export function seededRandom() {\n  return 1;\n}\n',
    );
    const rules = '.ast-grep/rules';
    put(dir, `${rules}/a.yml`, 'message: use lib/random.ts#seededRandom\n');
    put(dir, `${rules}/b.yml`, 'message: use lib/random.ts#missing\n');
    const result = run('tooling/docs/check.mjs', dir);
    assert.equal(result.code, 1);
    assert.match(
      result.output,
      /b\.yml:1 names `lib\/random\.ts#missing`, but lib\/random\.ts does not export `missing`/,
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
      run('tooling/guardrails/affected-tests.mjs', dir, ...files).output;
    const thing = affected('packages/x/src/thing.ts');
    assert.equal(thing, 'packages/x/tests/thing.test.ts\n');
    const other = affected('tests/other.test.ts', 'README.md');
    assert.equal(other, 'tests/other.test.ts\n');
  });
});

/** Runs the wiring check on a fixture git repo of the real wiring, changed. */
function wiringAfter(change) {
  return support.withTempDirectory((dir) => {
    copy(dir, 'package.json', 'pnpm-workspace.yaml', '.dependency-cruiser.cjs');
    copy(dir, 'tsconfig.json', 'tsconfig.strict.json', 'tsconfig.base.json');
    copy(dir, '.githooks', 'tooling/gates');
    copy(dir, '.github/workflows', '.ast-grep', 'tooling/verify.sh');
    execFileSync('git', ['init', '-q'], { cwd: dir });
    change(dir);
    return run('tooling/guardrails/check-wiring.mjs', dir);
  });
}

void test('the shipped hook, CI workflow, verify script and compiler flags pass the wiring check', () => {
  const result = wiringAfter(() => {});
  assert.equal(result.code, 0, result.output);
});

void test('dropping a verify step, adding a baseline-rewriting flag or unhooking CI fails the wiring check', () => {
  const result = wiringAfter((dir) => {
    const step = 'step duplication node tooling/guardrails/duplication.mjs';
    rewrite(dir, 'tooling/verify.sh', (text) =>
      text
        .replaceAll(step, 'true')
        .replace('file-size.mjs\n', 'file-size.mjs --tighten\n'),
    );
    rewrite(dir, '.github/workflows/ci.yml', (text) =>
      text.replace('tooling/verify.sh --all', 'pnpm test'),
    );
  });
  assert.equal(result.code, 1);
  for (const pattern of [
    /no longer runs `tooling\/guardrails\/duplication\.mjs`/,
    /passes `--tighten`/,
    /ci\.yml must contain `tooling\/verify\.sh --all --no-browsers`/,
  ])
    assert.match(result.output, pattern);
});

void test('a verify step without a budget or unrooted code fails the wiring check', () => {
  const result = wiringAfter((dir) => {
    rewrite(dir, MANIFEST, (text) => {
      const manifest = JSON.parse(text);
      manifest.steps = manifest.steps.filter((step) => step.name !== 'e2e');
      return JSON.stringify(manifest);
    });
    put(dir, 'engine/x.ts', '');
  });
  assert.equal(result.code, 1);
  for (const pattern of [
    /runs step `e2e`, which has no \{name, budgetS\}/,
    /engine\/ holds code \(engine\/x\.ts\)/,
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

void test('a shared package off the catalog, a loose pin or a package tsconfig without the strict base fails the wiring check', () => {
  const result = wiringAfter((dir) => {
    rewrite(dir, 'package.json', (text) =>
      text.replace('"typescript": "catalog:"', '"typescript": "5.9.3"'),
    );
    rewrite(dir, 'pnpm-workspace.yaml', (text) =>
      text.replace('fast-check: 4.11.0', "fast-check: '^4.11.0'"),
    );
    const deps = { '@kiln/core': '0.0.0', 'left-pad': '1.3.0' };
    put(dir, 'packages/x/package.json', JSON.stringify({ dependencies: deps }));
    const strictOff = { compilerOptions: { strict: false } };
    put(dir, 'packages/x/tsconfig.json', JSON.stringify(strictOff));
  });
  assert.equal(result.code, 1);
  for (const pattern of [
    /package\.json declares typescript as "5\.9\.3"; use "catalog:"/,
    /pins fast-check as \^4\.11\.0; pin an exact version/,
    /x\/package\.json declares @kiln\/core as "0\.0\.0"; use "workspace:\*"/,
    /declares left-pad as "1\.3\.0"; pin it in the pnpm-workspace\.yaml catalog/,
    /x\/tsconfig\.json must extend tsconfig\.base\.json/,
    /x\/tsconfig\.json sets `"strict": false`/,
  ])
    assert.match(result.output, pattern);
});

void test('dropping the browser exclusion from CI fails the wiring check', () => {
  const result = wiringAfter((dir) =>
    rewrite(dir, '.github/workflows/ci.yml', (text) =>
      text.replace(' --no-browsers', ''),
    ),
  );
  assert.equal(result.code, 1);
  assert.match(
    result.output,
    /must contain `tooling\/verify\.sh --all --no-browsers`/,
  );
});

for (const command of [
  'pnpm -s e2e',
  'pnpm -s vrt',
  'pnpm exec playwright test',
  'node scripts/fury-asset-inventory.mjs --check',
]) {
  void test(`adding ${command} to CI fails the wiring check`, () => {
    const result = wiringAfter((dir) =>
      rewrite(
        dir,
        '.github/workflows/ci.yml',
        (text) => text + `      - run: ${command}\n`,
      ),
    );
    assert.equal(result.code, 1);
    assert.match(result.output, /Keep browser and screenshot checks local/);
  });
}

void test('a manifest that drops a floor root from its roots fails the lint integrity check', () => {
  withRepo((dir) => {
    copy(dir, '.oxlintrc.json', 'package.json');
    rewrite(dir, MANIFEST, (text) => text.replace('"lib",', ''));
    const result = run('tooling/lint/lint-config-integrity.mjs', dir);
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
  const mesh = 'games/fury/src/view/fx/plasma.ts';
  const fired = await ruleNamesFiredBy('headless-simulation', mesh);
  assert.deepEqual(fired, ['headless-simulation']);
  const app = 'games/fury/src/ui/fury-app.tsx';
  const react = await ruleNamesFiredBy('react-confined', app);
  assert.deepEqual(react, ['react-confined']);
});
