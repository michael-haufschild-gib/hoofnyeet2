/**
 * Tests for tooling/docs/check.mjs beyond paths (those are in
 * tooling/lint-rules/guardrail-scripts.test.js): package and module symbols
 * resolved by the TypeScript checker through `export *`, bracketed gate
 * names, quarry paths at the commit in tooling/quarry.json, the agent doc
 * caps, the 32 KiB chain, skill frontmatter, line numbers, and the AGENTS.md
 * map against the manifest. Fixtures are temporary repositories holding the
 * real manifest.
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  copy,
  copyAppEntries,
  put,
  runScript,
  withTempDirectory,
} from '../../lint-rules/test-support.js';

const repoRoot = join(import.meta.dirname, '..', '..', '..');
const CHECK = join(repoRoot, 'tooling', 'docs', 'check.mjs');

/** Runs the doc check against `dir`. */
function check(dir) {
  return runScript(CHECK, ['--root', dir]);
}

/** A fixture repository with a package, a module and the gate configs the brackets name. */
function withDocsRepo(run) {
  return withTempDirectory((dir) => {
    copy(dir, 'tooling/gates/manifest.json', 'games/fury/package.json');
    copyAppEntries(dir);
    put(dir, 'apps/web/src/main.tsx', 'export const entry = 1;\n');
    put(
      dir,
      'packages/a/package.json',
      JSON.stringify({ name: '@kiln/a', exports: { '.': './src/index.ts' } }),
    );
    put(dir, 'packages/a/src/index.ts', "export * from './inner.ts';\n");
    put(
      dir,
      'packages/a/src/inner.ts',
      'export const shown = { member: 1 };\nexport interface Thing {\n  size: number;\n}\n',
    );
    put(dir, 'lib/mod.ts', 'export function helper() {\n  return 1;\n}\n');
    put(
      dir,
      '.oxlintrc.json',
      JSON.stringify({ rules: { 'kiln/hot-no-alloc': 'error' } }),
    );
    put(dir, '.ast-grep/rules/kiln-view.yml', 'id: kiln-view\n');
    put(
      dir,
      '.dependency-cruiser.cjs',
      "module.exports = { forbidden: [{ name: 'sim-pure' }] };\n",
    );
    return run(dir);
  });
}

/** `count` numbered lines of filler text. */
function lines(count, width = 10) {
  return Array.from({ length: count }, (_, index) =>
    `${index}`.padEnd(width, '.'),
  ).join('\n');
}

void test('package and module symbols resolve through export * and members, and each miss names its line', () => {
  withDocsRepo((dir) => {
    const good =
      '@app/web#entry, @game/fury, @kiln/a#shown, @kiln/a#Thing, @kiln/a#shown.member and `lib/mod.ts#helper`';
    put(dir, 'docs/good.md', `${good}\n`);
    put(
      dir,
      'docs/bad.md',
      'Use @kiln/a#gone.\nAnd @kiln/a#shown.nope.\nAnd `lib/mod.ts#missing`.\nAnd @kiln/nope.\nAnd @app/missing.\nAnd @app/web#missing.\n',
    );
    const result = check(dir);
    assert.equal(result.code, 1);
    for (const pattern of [
      /docs\/bad\.md:1 names `@kiln\/a#gone`, but packages\/a\/src\/index\.ts does not export `gone`/,
      /docs\/bad\.md:2 names `@kiln\/a#shown\.nope`, but `shown` \(exported by packages\/a\/src\/index\.ts\) has no member `nope`/,
      /docs\/bad\.md:3 names `lib\/mod\.ts#missing`, but lib\/mod\.ts does not export `missing`/,
      /docs\/bad\.md:4 names `@kiln\/nope`, which is not a workspace package/,
      /docs\/bad\.md:5 names `@app\/missing`, which is not a workspace package/,
      /docs\/bad\.md:6 names `@app\/web#missing`, but apps\/web\/src\/main\.tsx does not export `missing`/,
    ])
      assert.match(result.output, pattern);
    assert.equal(result.output.includes('good.md'), false, result.output);
  });
});

void test('a bracketed gate must name an ast-grep rule, a cruiser rule, an oxlint rule, a step, a meta-gate or a test file', () => {
  withDocsRepo((dir) => {
    const good =
      '[ast-grep:kiln-view] [depcruise:sim-pure] [oxlint:kiln/hot-no-alloc] [gate:golden] [gate:port-has-fake] [test:lib/mod.ts: helper returns 1]';
    put(
      dir,
      'AGENTS.md',
      `${good}\n[ast-grep:kiln-nope] [gate:no-such] [test:lib/gone.test.ts]\n`,
    );
    const result = check(dir);
    assert.equal(result.code, 1);
    for (const pattern of [
      /AGENTS\.md:2 \[ast-grep:kiln-nope\] names no ast-grep gate/,
      /AGENTS\.md:2 \[gate:no-such\] names no gate gate/,
      /AGENTS\.md:2 \[test:lib\/gone\.test\.ts\] names a test file that does not exist/,
    ])
      assert.match(result.output, pattern);
    assert.equal(/AGENTS\.md:1 /.test(result.output), false, result.output);
  });
});

void test('a quarry path must exist at the commit tooling/quarry.json names, even once deleted from the tree', () => {
  withDocsRepo((dir) => {
    const git = (...args) =>
      execFileSync(
        'git',
        [
          '-c',
          'user.name=kiln',
          '-c',
          'user.email=kiln@example.invalid',
          ...args,
        ],
        { cwd: dir, encoding: 'utf8' },
      );
    git('init', '-q');
    put(dir, 'old/game.ts', 'export const kept = 1;\n');
    git('add', 'old/game.ts');
    git('commit', '-q', '-m', 'quarry');
    const sha = git('rev-parse', 'HEAD').trim();
    rmSync(join(dir, 'old'), { recursive: true });
    put(
      dir,
      'docs/port.md',
      'From quarry:old/game.ts and quarry:old/never.ts.\n',
    );
    const missing = check(dir);
    assert.match(
      missing.output,
      /docs\/port\.md:1 names `quarry:old\/game\.ts`, but tooling\/quarry\.json with a "sha" is missing/,
    );
    put(dir, 'tooling/quarry.json', JSON.stringify({ sha }));
    const result = check(dir);
    assert.equal(result.code, 1);
    assert.match(
      result.output,
      /names `quarry:old\/never\.ts`, but it is not in the quarry commit/,
    );
    assert.equal(
      result.output.includes('quarry:old/game.ts'),
      false,
      result.output,
    );
  });
});

void test('the root AGENTS.md over 100 lines, a package AGENTS.md over 40 and a skill over 150 each fail on their cap', () => {
  withDocsRepo((dir) => {
    put(dir, 'AGENTS.md', lines(101));
    put(dir, 'packages/a/AGENTS.md', lines(41));
    put(
      dir,
      '.claude/skills/add-cue/SKILL.md',
      `---\nname: add-cue\ndescription: Add a cue.\n---\n${lines(150)}`,
    );
    const result = check(dir);
    assert.equal(result.code, 1);
    for (const pattern of [
      /AGENTS\.md has 101 lines; the cap is 100/,
      /packages\/a\/AGENTS\.md has 41 lines; the cap is 40/,
      /SKILL\.md has 154 lines; the cap is 150/,
    ])
      assert.match(result.output, pattern);
  });
});

void test('AGENTS.md files on one path past 32 KiB fail, and a skill needs its folder name and a short description', () => {
  withDocsRepo((dir) => {
    put(dir, 'AGENTS.md', lines(90, 300));
    put(dir, 'packages/a/AGENTS.md', lines(30, 200));
    const description = 'x'.repeat(1537);
    put(
      dir,
      '.claude/skills/add-cue/SKILL.md',
      `---\nname: add-cues\ndescription: >-\n  ${description}\n---\nBody.\n`,
    );
    const result = check(dir);
    assert.equal(result.code, 1);
    for (const pattern of [
      /AGENTS\.md \+ packages\/a\/AGENTS\.md add up to \d+ bytes; .* the limit is 32768/,
      /SKILL\.md must open with frontmatter `name: add-cue`/,
      /SKILL\.md needs a frontmatter `description` of 1 to 1536 characters .*it has 1537/,
    ])
      assert.match(result.output, pattern);
  });
});

void test('a line number in an agent doc or a rule message fails while other documents may carry one', () => {
  withDocsRepo((dir) => {
    put(dir, 'AGENTS.md', 'See `lib/mod.ts`:3 and lib/mod.ts:3.\n');
    put(
      dir,
      '.ast-grep/rules/kiln-view.yml',
      'id: kiln-view\nmessage: see lines 4-9 of the view\n',
    );
    put(dir, 'docs/history.md', 'Fixed at lib/mod.ts:3.\n');
    const result = check(dir);
    assert.equal(result.code, 1);
    assert.match(
      result.output,
      /AGENTS\.md:1 points at `lib\/mod\.ts:3`, a line number/,
    );
    assert.match(
      result.output,
      /kiln-view\.yml:2 points at `lines 4`, a line number/,
    );
    assert.equal(result.output.includes('history.md'), false, result.output);
  });
});

void test('a hand-edited AGENTS.md map fails the doc check until gates:sync renders it from the manifest again', () => {
  withDocsRepo((dir) => {
    copy(dir, '.oxfmtrc.json', '.oxlintrc.json');
    symlinkSync(join(repoRoot, 'node_modules'), join(dir, 'node_modules'));
    const manifestPath = join(dir, 'tooling/gates/manifest.json');
    const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'));
    manifest.packages = {
      a: { layer: 0, tags: [], deps: [], npm: [], dom: false, agents: 9 },
    };
    Object.assign(manifest, { tagged: {}, exempt: [], games: { folders: {} } });
    writeFileSync(manifestPath, JSON.stringify(manifest));
    put(
      dir,
      'AGENTS.md',
      '# Agents\n\n<!-- gates:map -->\n| packages/a | 9 | hand-written | - |\n<!-- /gates:map -->\n',
    );
    const stale = check(dir);
    assert.equal(stale.code, 1);
    assert.match(
      stale.output,
      /the map in AGENTS\.md does not match tooling\/gates\/manifest\.json\. Run `pnpm gates:sync`/,
    );
    const sync = runScript(join(repoRoot, 'tooling', 'gates', 'gates.mjs'), [
      'sync',
      '--root',
      dir,
    ]);
    assert.equal(sync.code, 0, sync.output);
    const synced = check(dir);
    assert.equal(synced.code, 0, synced.output);
  });
});

void test('the repository documents and messages pass the doc check, every symbol, gate and quarry path included', () => {
  const result = runScript(CHECK, []);
  assert.equal(result.code, 0, result.output);
});
