/**
 * The canary's plants (tooling/gates/tests/canary.test.mjs): a new package
 * (packages/x, tagged pure), a new game (games/x with sim, view and ui) and a
 * web app (apps/web) and new tooling folder (tooling/x), each holding one violation per gate in
 * every root that gate covers; a new top-level code folder outside the
 * manifest roots; a legacy file Fury's closure does not reach beside one it
 * does; and the lists of planted paths each gate's output must name.
 */

import { plant } from './fixture.mjs';

const P = 'packages/x/src';
const S = 'games/x/src/sim';
const V = 'games/x/src/view';
const U = 'games/x/src/ui';
const A = 'apps/web/src';
const T = 'tooling/x';
const DOC = '/** Plant. */\n';

/** A code file in a new top-level folder that no manifest root covers. */
export const UNROOTED = 'extras/plant-unrooted.ts';
/** The legacy directory of the closure plants; the real tree has none left, so declareX declares it. */
const LEGACY = 'games/fury/src/legacy';
/** A legacy file Fury reaches, through the plant at apps/web/src/main.tsx. */
export const KEPT = `${LEGACY}/plant-kept.ts`;
/** A legacy file nothing Fury builds, plays or tests imports. */
export const STRAY = `${LEGACY}/plant-stray.ts`;

/** The generated file with no generator, planted in the game's sim. */
export const UNCLAIMED = `${S}/plant-tables.gen.ts`;

/** ast-grep rule id to the file planted for it, and that file's code. */
export const AST_GREP_PLANTS = {
  'no-inline-style-declarations': [
    `${U}/plant-style.tsx`,
    "export const Plant = () => <div style={{ color: 'red' }} />;",
  ],
  'no-math-random': [
    `${U}/plant-random.ts`,
    'export const plant = () => Math.random();',
  ],
  'no-non-null-assertion': [
    `${V}/plant-bang.ts`,
    'export const plant = (value?: number) => value!;',
  ],
  'no-raw-fetch': [
    `${U}/plant-fetch.ts`,
    "export const plant = () => fetch('/x');",
  ],
  'no-raw-storage': [
    `${U}/plant-storage.ts`,
    "export const plant = () => localStorage.getItem('x');",
  ],
  'no-raw-string-id': [
    `${V}/plant-id.ts`,
    'export const plant = (id: string) => id;',
  ],
  'no-silent-catch': [
    `${V}/plant-catch.ts`,
    'export function plant(run: () => void) {\n  try {\n    run();\n  } catch {\n    return null;\n  }\n  return 1;\n}',
  ],
  'no-type-assertion': [
    `${V}/plant-cast.ts`,
    'export const plant = (value: unknown) => value as number;',
  ],
  'no-wait-for-timeout': [
    'games/x/tests/plant.spec.ts',
    'export const plant = (page: { waitForTimeout(ms: number): void }) =>\n  page.waitForTimeout(10);',
  ],
  'no-wall-clock-in-simulation': [
    `${S}/plant-clock.ts`,
    'export const plant = () => Date.now();',
  ],
  'kiln-pure': [
    `${P}/plant-pure.ts`,
    'export const plant = (x: number) => Math.sin(x);',
  ],
  'kiln-pure-pow': [
    `${S}/plant-pow.ts`,
    'export const plant = (x: number) => 2 ** x;',
  ],
  'kiln-pure-nonfinite': [
    `${P}/plant-infinity.ts`,
    'export const plant = () => Infinity;',
  ],
  'kiln-sim-class': [`${S}/plant-class.ts`, 'export class Plant {}'],
  'kiln-sim-collections': [
    `${S}/plant-map.ts`,
    'export type Plant = Map<string, number>;',
  ],
  'kiln-view': [
    `${V}/plant-now.ts`,
    'export const plant = () => performance.now();',
  ],
  'kiln-gpu-owner': [
    `${V}/plant-gpu.ts`,
    "import { RenderTexture } from 'pixi.js';\n\nexport const plant = () => RenderTexture.create({ width: 1 });",
  ],
  'kiln-audio-owner': [
    `${U}/plant-audio.ts`,
    'export const plant = () => new AudioContext();',
  ],
  'kiln-platform-owner': [
    `${U}/plant-listen.ts`,
    "export const plant = (fn: () => void) =>\n  window.addEventListener('resize', fn);",
  ],
  'kiln-shipped': [
    `${V}/plant-v7.ts`,
    'export const plant = (g: { beginFill(color: number): void }) => g.beginFill(0);',
  ],
};

/** The same body under a different name, long enough for jscpd. */
function copied(name, typed) {
  const rows = typed ? 'rows: { width: number; height: number }[]' : 'rows';
  return `${DOC}export function ${name}(${rows}) {
  let total = 0;
  for (const row of rows) {
    const area = row.width * row.height;
    const border = 2 * (row.width + row.height);
    const corners = Math.min(row.width, row.height) * 4;
    total += area + border + corners;
  }
  return total > 0 ? total : -total;
}
`;
}

/** Files named `<stem>.<ext>` in each tree, .tsx in ui and .mjs in tooling when asked. */
function inTrees(
  stem,
  { trees = [P, S, V, U, A, T], tsx = false, tooling = 'mjs' } = {},
) {
  return trees.map((tree) => {
    if (tree === T) return `${T}/${stem}.${tooling}`;
    return `${tree}/${stem}.${(tree === U || tree === A) && tsx ? 'tsx' : 'ts'}`;
  });
}

/** Planted paths the format gate must name. */
export const FORMAT = inTrees('plant-format', { tsx: true });
/** Planted paths the types gate must name. */
export const TYPES = inTrees('plant-types', { tsx: true, tooling: 'ts' });
/** Planted paths the strict gate must name. */
export const STRICT = inTrees('plant-strict', {
  trees: [S, V, U, T],
  tooling: 'ts',
});
/** Planted paths the lint gate must name. */
export const LINT = inTrees('plant-lint', { tsx: true });
/** Planted paths the suppress gate must name. */
export const SUPPRESS = inTrees('plant-suppress');
/** Planted paths the crowds gate must name. */
export const CROWDS = [P, S, V, U, A, T].map((tree) => `${tree}/crowd`);
/** Planted paths the copies gate must name. */
export const COPIES = [
  [`${P}/plant-copy.ts`, `${S}/plant-copy.ts`],
  [`${V}/plant-copy.ts`, `${U}/plant-copy.ts`],
  [`${A}/plant-copy.ts`, `${A}/plant-copy-twin.ts`],
  [`${T}/plant-copy.mjs`, `${T}/plant-copy-twin.mjs`],
];
/** Planted paths the big gate must name. */
export const BIG = inTrees('plant-big');
/** Planted paths the twins gate must name. */
export const TWINS = inTrees('plant-twin', { trees: [P, S, V, U, A] });
/** Planted paths the layers gate must name. */
export const LAYERS = [
  `${P}/plant-layer.ts`,
  `${S}/plant-layer.ts`,
  `${V}/plant-layer.ts`,
  `${U}/plant-layer.ts`,
  `${T}/plant-layer.mjs`,
  `${A}/plant-layer.ts`,
];
/** Planted paths the docs gate must name. */
export const DOCS = [
  'packages/x/AGENTS.md',
  'games/x/AGENTS.md',
  'tooling/x/README.md',
  'apps/web/AGENTS.md',
];

/** Adds packages/x to the manifest, as `pnpm kiln new package x` would, and the legacy directory of the closure plants. */
export function declareX(manifest) {
  manifest.legacy = [LEGACY];
  manifest.apps.web = { entry: 'src/main.tsx', game: 'x', npm: [] };
  manifest.packages.x = {
    layer: 1,
    tags: ['pure'],
    deps: ['core'],
    npm: [],
    dom: false,
    agents: manifest.wave,
  };
  manifest.packages.testkit.deps.push('x');
}

const WEB_STRICT = `${A}/plant-strict.ts`;
const WEB_NODE = `${A}/plant-node.ts`;
/** Browser type errors that the app's project must report independently of the root config. */
export const WEB_TYPES = [WEB_STRICT, WEB_NODE];
/** Direct storage access must fail inside an app even when the game is clean. */
export const WEB_STORAGE = `${A}/plant-storage.ts`;

/** The web project includes its whole source tree and no Node globals. */
function plantBrowser(put) {
  put(
    'apps/web/package.json',
    JSON.stringify({
      name: '@app/web',
      private: true,
      type: 'module',
      scripts: {
        build: 'pnpm -w run build:player --target web',
        typecheck: 'tsc -b',
      },
      dependencies: { '@game/x': 'workspace:*' },
    }),
  );
  put(
    'apps/web/tsconfig.json',
    JSON.stringify({
      extends: '../../tsconfig.base.json',
      compilerOptions: {
        lib: ['ES2022', 'DOM'],
        types: ['vite/client'],
        rootDir: '.',
        outDir: '../../node_modules/.cache/kiln-tsc/apps/web',
      },
      include: ['src'],
    }),
  );
  put(WEB_NODE, `${DOC}export const plant = process.cwd();\n`);
  put(WEB_STORAGE, `${DOC}${AST_GREP_PLANTS['no-raw-storage'][1]}\n`);
  put(DOCS[3], 'Read `apps/web/src/absent.ts` first.\n');
  put(
    `${A}/main.tsx`,
    `import { plant as kept } from '../../../${KEPT}';\n\n${DOC}export const plant = kept;\n`,
  );
}

/** Writes the new roots and every plant into the fixture. */
export function plantAll(root) {
  const put = (path, text) => plant(root, path, text);
  put(
    'packages/x/package.json',
    JSON.stringify({
      name: '@kiln/x',
      private: true,
      type: 'module',
      sideEffects: false,
      exports: { '.': './src/index.ts' },
    }),
  );
  put(
    'packages/x/tsconfig.json',
    JSON.stringify({
      extends: '../../tsconfig.base.json',
      compilerOptions: {
        rootDir: '.',
        outDir: '../../node_modules/.cache/kiln-tsc/x',
      },
      include: ['src'],
    }),
  );
  put(
    `${P}/index.ts`,
    `${DOC}export type { PlantPort } from './plant-port.ts';\n`,
  );
  put(
    `${P}/plant-port.ts`,
    `${DOC}export interface PlantPort {\n  /** Plant. */\n  plantDepth(level: number): number;\n}\n`,
  );
  put(
    'games/x/package.json',
    JSON.stringify({
      name: '@game/x',
      private: true,
      type: 'module',
      dependencies: { 'pixi.js': 'catalog:', react: 'catalog:' },
    }),
  );
  FORMAT.forEach((path) => put(path, `${DOC}export const plant = { a:1 } ;\n`));
  TYPES.forEach((path) =>
    put(path, `${DOC}export const plant: number = 'text';\n`),
  );
  [...STRICT, WEB_STRICT].forEach((path) =>
    put(
      path,
      `${DOC}export function plant(list: number[]): number {\n  return list[0];\n}\n`,
    ),
  );
  LINT.forEach((path) => put(path, 'export const plant = 1;\n'));
  const directive = `// oxlint-${'disable'}-next-line no-console`;
  SUPPRESS.forEach((path) =>
    put(path, `${DOC}${directive}\nexport const plant = 1;\n`),
  );
  for (const crowd of CROWDS)
    for (let index = 0; index < 21; index += 1)
      put(`${crowd}/c${index}.css`, '');
  for (const [path, code] of Object.values(AST_GREP_PLANTS))
    put(path, `${DOC}${code}\n`);
  COPIES.flat().forEach((path, index) =>
    put(path, copied(`plantSum${index}`, !path.endsWith('.mjs'))),
  );
  const rows = Array.from({ length: 351 }, (_, index) => `  ${index},`).join(
    '\n',
  );
  BIG.forEach((path) =>
    put(path, `${DOC}export const plant = [\n${rows}\n];\n`),
  );
  TWINS.forEach((path) =>
    put(path, `${DOC}export function plantTwin() {\n  return 1;\n}\n`),
  );
  plantLayers(put);
  put(DOCS[0], 'Read `packages/x/src/gone.ts` first.\n');
  put(DOCS[1], 'Draw with @kiln/x#plantMissing.\n');
  put(DOCS[2], 'Held by [gate:no-such-gate].\n');
  put('games/x/src/net/plant.ts', `${DOC}export const plant = 1;\n`);
  put(UNCLAIMED, `${DOC}export const plant = 1;\n`);
  for (const path of [UNROOTED, KEPT, STRAY])
    put(path, `${DOC}export const plant = 1;\n`);
  plantBrowser(put);
}

/** One forbidden import per tree. */
function plantLayers(put) {
  put(
    LAYERS[0],
    `import { plant as view } from '../../../games/x/src/view/plant-layer.ts';\n\n${DOC}export const plant = view;\n`,
  );
  put(
    LAYERS[1],
    `import { useState } from 'react';\n\n${DOC}export const plant = useState;\n`,
  );
  put(
    LAYERS[2],
    `import { plant as ui } from '../ui/plant-layer.ts';\n\n${DOC}export const plant = ui;\n`,
  );
  put(
    LAYERS[3],
    `import { Sprite } from 'pixi.js';\n\n${DOC}export const plant = Sprite;\n`,
  );
  put(LAYERS[4], `import './missing-module.mjs';\n`);
  put(LAYERS[5], `import 'node:fs';\n`);
}
