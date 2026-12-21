import assert from 'node:assert/strict';
import test from 'node:test';
import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  symlinkSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { affectedTests } from '../../guardrails/affected-tests.mjs';
import { join } from 'node:path';
import { renderOutputs } from '../outputs.mjs';
import { workspaceProblems } from '../../guardrails/wiring-packages.mjs';
import {
  browserSpecs,
  codeRoots,
  readManifest,
  shippedRoots,
  unitTests,
} from '../roots.mjs';
import { astGrepScope, matchesAny } from '../scopes.mjs';
import { copy, put, withTempDirectory } from '../../lint-rules/test-support.js';

const MANIFEST = 'tooling/gates/manifest.json';
const WEB = 'apps/web/src/main.tsx';

void test('a web workspace places application sources under shipped checks and discovers only the intended tests', () => {
  withTempDirectory((dir) => {
    copy(dir, MANIFEST);
    const unit = 'apps/web/tests/start.test.ts';
    const browser = 'apps/web/tests/browser/start.spec.ts';
    for (const path of [WEB, unit, browser, 'apps/web/scripts/start.ts'])
      put(dir, path, '');
    assert.deepEqual(codeRoots(dir), ['apps', 'tooling']);
    assert.deepEqual(shippedRoots(dir), ['apps/web/src']);
    assert.deepEqual(unitTests(dir), [unit]);
    assert.deepEqual(browserSpecs(dir), [browser]);
    const manifest = readManifest(dir);
    const scope = astGrepScope(manifest, 'kiln-platform-owner', dir);
    assert.equal(matchesAny(WEB, scope.files), true);
    assert.equal(matchesAny(WEB, scope.ignores), false);
    assert.equal(matchesAny(unit, scope.files), false);
    const waiting = astGrepScope(manifest, 'no-wait-for-timeout', dir);
    assert.equal(matchesAny(browser, waiting.files), true);
  });
});

void test('sync adds the web project and its tests to the root build graph in order', () => {
  withTempDirectory((dir) => {
    copy(dir, MANIFEST, 'tsconfig.json', 'apps/web/tsconfig.json');
    put(dir, 'apps/web/tests/tsconfig.json', '{}');
    const [output] = renderOutputs(dir, readManifest(dir), ['tsconfig.json']);
    const project = JSON.parse(output.expected);
    assert.deepEqual(project.references, [
      { path: 'apps/web' },
      { path: 'apps/web/tests' },
    ]);
    assert.equal(project.exclude.includes('apps/*/src'), true);
  });
});

function workspace(change) {
  return withTempDirectory((dir) => {
    copy(
      dir,
      MANIFEST,
      'pnpm-workspace.yaml',
      'apps/web/package.json',
      'apps/web/tsconfig.json',
    );
    put(dir, WEB, '');
    const read = (path) => readFileSync(join(dir, path), 'utf8');
    const edit = (path, apply) => {
      const spec = JSON.parse(read(path));
      apply(spec);
      put(dir, path, JSON.stringify(spec));
    };
    change(dir, read, edit);
    return workspaceProblems(dir).join('\n');
  });
}

void test('the web workspace rejects loose workspace links and React pins even if the root has both packages installed', () => {
  const found = workspace((_dir, _read, edit) =>
    edit('apps/web/package.json', ({ dependencies }) => {
      dependencies['@game/fury'] = '0.0.0';
      dependencies['@kiln/core'] = '^0.0.0';
      dependencies.react = '19.2.6';
    }),
  );
  assert.match(
    found,
    /apps\/web\/package\.json declares @game\/fury as "0\.0\.0"; use "workspace:\*"/,
  );
  assert.match(found, /@kiln\/core as "\^0\.0\.0"; use "workspace:\*"/);
  assert.match(found, /react as "19\.2\.6"; use "catalog:"/);
});

void test('app wiring rejects a dropped workspace glob and a browser project that admits Node globals or turns off strict flags', () => {
  const found = workspace((dir, read, edit) => {
    const pnpm = 'pnpm-workspace.yaml';
    put(dir, pnpm, read(pnpm).replace('  - apps/*\n', ''));
    edit('apps/web/tsconfig.json', (config) => {
      delete config.extends;
      config.compilerOptions.types.push('node');
      config.compilerOptions.strict = false;
    });
  });
  assert.match(found, /pnpm-workspace\.yaml .*apps\/\*/);
  assert.match(
    found,
    /apps\/web\/tsconfig\.json must extend tsconfig\.base\.json/,
  );
  assert.match(found, /apps\/web\/tsconfig\.json sets `"strict": false`/);
  assert.match(found, /apps\/web\/tsconfig\.json .*vite\/client/);
});

void test('an undeclared app or a web workspace missing its private flag, build or game dependency fails wiring', () => {
  const found = workspace((dir, _read, edit) => {
    put(dir, 'apps/unlisted/src/main.ts', '');
    edit('apps/web/package.json', (app) => {
      delete app.private;
      delete app.scripts.build;
      delete app.dependencies['@game/fury'];
    });
  });
  for (const needle of [
    'apps/unlisted',
    'private',
    'scripts.build',
    '@game/fury',
  ])
    assert.equal(found.includes(needle), true, found);
});

void test('store SDK declarations in the root, Fury or the browser cannot leak into the shared player', () => {
  const found = workspace((dir, _read, edit) => {
    put(
      dir,
      'package.json',
      JSON.stringify({ devDependencies: { electron: '1.0.0' } }),
    );
    put(
      dir,
      'games/fury/package.json',
      JSON.stringify({ dependencies: { '@capacitor/core': '1.0.0' } }),
    );
    edit('apps/web/package.json', (app) => {
      app.dependencies['@rbxts/types'] = '1.0.0';
    });
  });
  for (const needle of ['electron', '@capacitor/core', '@rbxts/types'])
    assert.equal(found.includes(needle), true, found);
});

void test('changes to Fury or its device reach the browser through the dynamic player entry', async (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'kiln-app-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  copy(
    dir,
    'games/fury/package.json',
    'packages/platform/package.json',
    'apps/web/package.json',
    'apps/web/src/player.tsx',
    WEB,
  );
  for (const [scope, name, source] of [
    ['@game', 'fury', 'games/fury'],
    ['@kiln', 'platform', 'packages/platform'],
  ]) {
    const link = join(dir, 'apps/web/node_modules', scope);
    mkdirSync(link, { recursive: true });
    symlinkSync(join(dir, source), join(link, name));
  }
  const screen = 'games/fury/src/ui/screen.ts';
  put(dir, screen, 'export const start = 1;');
  put(
    dir,
    'games/fury/src/index.ts',
    "export { start } from './ui/screen.ts';",
  );
  const driver = 'packages/platform/src/index.ts';
  put(dir, driver, 'export const webPlatform = 1;');
  assert.deepEqual(await affectedTests(dir, [screen], [WEB]), [WEB]);
  assert.deepEqual(await affectedTests(dir, [driver], [WEB]), [WEB]);
});

void test('web wiring rejects a renamed workspace and undeclared runtime dependencies', () => {
  const found = workspace((_dir, _read, edit) =>
    edit('apps/web/package.json', (app) => {
      app.name = '@app/other';
      app.dependencies['@game/other'] = 'workspace:*';
      app.dependencies['pixi.js'] = 'catalog:';
    }),
  );
  for (const needle of ['@app/web', '@game/other', 'pixi.js'])
    assert.equal(found.includes(needle), true, found);
});

void test('mobile admits only its runtime and native packages in production with the CLI isolated in development', () => {
  const file = 'apps/mobile/package.json';
  const seed = (dir) => {
    copy(dir, file, 'apps/mobile/tsconfig.json');
    put(dir, 'apps/mobile/src/main.tsx', '');
  };
  assert.doesNotMatch(workspace(seed), /apps\/mobile\//);
  const failures = workspace((dir, _read, edit) => {
    seed(dir);
    edit(file, (app) => {
      app.dependencies['@capacitor/cli'] = 'catalog:';
      app.devDependencies['@capacitor/ios'] = 'catalog:';
      app.devDependencies['@capacitor/other'] = 'catalog:';
      app.devDependencies['@capacitor/app'] = 'catalog:';
      app.devDependencies['electron'] = 'catalog:';
      delete app.devDependencies['@capacitor/cli'];
    });
  });
  for (const name of [
    '@capacitor/cli',
    '@capacitor/ios',
    '@capacitor/other',
    '@capacitor/app',
    'electron',
  ])
    assert.equal(
      failures.includes('apps/mobile/package.json declares ' + name),
      true,
      failures,
    );
  assert.match(failures, /needs @capacitor\/cli/);
});
