/**
 * @kiln/testkit: what the packages' tests share (layer T). It may import any
 * package; shipped code never imports it. It opens with the package contract
 * that every packages/<p>/tests/contract.test.ts checks: a source-first entry,
 * dependencies only from the package's layer (through `workspace:*` or the
 * pnpm catalog), and DOM types only for packages that run in the page. Then
 * the fakes and probes: ManualClock (the ClockPort fake), a fake for every
 * other port (FakeFrames, FakeKv, FakePlatform and the rest), FakeMedia for
 * the asset loader, FakeAudioContext for the audio engine, FakeRenderHost,
 * and scavenges (GC counts for allocation budgets).
 *
 * Sim tooling, for any @kiln/core SimDef:
 * - playSim: a bot plays the sim headlessly to a stop condition, recorded as
 *   the InputLog the Runner would write;
 * - checkGolden, divergence, statePath, summaryDiff: a golden log replayed
 *   against its checks and summary, and the first tick and state path where
 *   two runs part (a determinism bug, or a drift against a reference build);
 * - sweep and bootstrap: a sim over many seeds, each summary field as a
 *   mean with a seeded bootstrap interval;
 * - arb.log: fast-check plans played into valid InputLogs, for property
 *   tests (the test brings fast-check).
 *
 * Browser fixtures: FixtureMount and FixtureHandle, the shape of a
 * packages/<p>/tests/browser/fixtures/<name>.ts module that the e2e harness
 * (tooling/e2e/harness.html) mounts for that package's browser specs.
 */

export { arb, type LogPlan, type LogShape } from './arb.ts';
export * from './fakes/assets.ts';
export * from './fakes/audio.ts';
export { ManualClock } from './fakes/clock.ts';
export * from './fakes/platform.ts';
export * from './fakes/ports.ts';
export * from './fakes/render.ts';
export {
  metronome,
  type MetronomeCommand,
  type MetronomeFlowEvent,
  type MetronomeGroup,
  type MetronomeSave,
  type MetronomeScreen,
  type MetronomeUi,
} from './fixture-game/game.ts';
export { MetronomeProbe, type ProbeCall } from './fixture-game/probe.ts';
export {
  METRONOME_BEATS,
  METRONOME_WINDOW,
  metronomeBeatTick,
  metronomeBot,
  type MetronomeEvent,
  metronomeLane,
  type MetronomeLane,
  type MetronomeOptions,
  metronomeSim,
  type MetronomeState,
  metronomeTaps,
  type MissReason,
} from './fixture-game/sim.ts';
export { type FixtureHandle, type FixtureMount } from './harness.ts';
export {
  checkGolden,
  divergence,
  type Golden,
  type GoldenCheck,
  type SummaryDiff,
  summaryDiff,
} from './golden.ts';
export {
  type PlayedSim,
  type PlayOptions,
  playSim,
  type SimBot,
} from './play.ts';
export { scavenges } from './scavenges.ts';
export {
  type ProbeContainer,
  sceneProbe,
  type SceneLine,
} from './scene-probe.ts';
export { statePath } from './state-path.ts';
export {
  bootstrap,
  type BootstrapOptions,
  type Estimate,
  sweep,
  type SweepResult,
  type SweepRun,
  type SweepSpec,
} from './sweep.ts';

/** What a package may depend on and whether it runs in the page. */
interface Layer {
  /** Workspace packages (`@kiln/<p>`) and catalog npm packages it may use. */
  readonly deps: readonly string[];
  /** True for a package that runs in the page and compiles with DOM types. */
  readonly dom: boolean;
}

/** Every package an upper layer may import, then npm packages of the catalog. */
const EVERYTHING = [
  '@kiln/core',
  '@kiln/rig',
  '@kiln/assets',
  '@kiln/physics',
  '@kiln/audio',
  '@kiln/render',
  '@kiln/platform',
  '@kiln/rig-pixi',
  '@kiln/rig-physics',
  '@kiln/host',
  '@kiln/react',
  '@dimforge/rapier2d-deterministic-compat',
  '@playwright/test',
  'fast-check',
  'pixi.js',
  'react',
  'react-dom',
  'tsx',
  'typescript',
];

/** The layering of the packages: what each may import (design §1). */
const LAYERS: Readonly<Record<string, Layer>> = {
  core: { dom: false, deps: [] },
  rig: { dom: false, deps: ['@kiln/core'] },
  assets: { dom: true, deps: ['@kiln/core'] },
  physics: {
    dom: false,
    deps: ['@kiln/core', '@dimforge/rapier2d-deterministic-compat'],
  },
  audio: { dom: true, deps: ['@kiln/core', '@kiln/assets'] },
  render: { dom: true, deps: ['@kiln/core', '@kiln/assets', 'pixi.js'] },
  platform: { dom: true, deps: ['@kiln/core'] },
  'rig-pixi': {
    dom: true,
    deps: ['@kiln/core', '@kiln/rig', '@kiln/render', 'pixi.js'],
  },
  'rig-physics': {
    dom: false,
    deps: ['@kiln/core', '@kiln/rig', '@kiln/physics'],
  },
  host: {
    dom: true,
    deps: [
      '@kiln/core',
      '@kiln/assets',
      '@kiln/audio',
      '@kiln/render',
      '@kiln/platform',
    ],
  },
  react: {
    dom: true,
    deps: ['@kiln/core', '@kiln/host', 'react', 'react-dom'],
  },
  testkit: { dom: true, deps: EVERYTHING },
};

/** Reads a UTF-8 text file, as `readFileSync` from node:fs does. */
export type ReadText = (path: string, encoding: 'utf8') => string;

const ENTRY = './src/index.ts';
const BASE = '../../tsconfig.base.json';
const DEPENDENCY_FIELDS = [
  'dependencies',
  'devDependencies',
  'peerDependencies',
  'optionalDependencies',
];

/**
 * Every way the package around `testDir` (its tests/ folder) breaks the
 * package contract, one `[AGENT FIX]` line each; empty when it holds.
 * `entry` is the module namespace of the package's src/index.ts and
 * `exports` every name it should export.
 */
export function packageContractProblems(
  read: ReadText,
  testDir: string,
  entry: object,
  exports: readonly string[],
): string[] {
  const root = testDir.replace(/[\\/]tests[\\/]?$/, '');
  const name = root.split(/[\\/]/).pop() ?? '';
  const where = `packages/${name}`;
  const layer = LAYERS[name];
  if (layer === undefined) {
    return [
      `[AGENT FIX]: ${where} has no entry in the layer table of packages/testkit/src/index.ts; add what it may import there first.`,
    ];
  }
  const manifest: unknown = JSON.parse(read(`${root}/package.json`, 'utf8'));
  const tsconfig: unknown = JSON.parse(read(`${root}/tsconfig.json`, 'utf8'));
  return [
    ...manifestProblems(where, name, manifest),
    ...dependencyProblems(where, manifest, layer.deps),
    ...tsconfigProblems(where, tsconfig),
    ...domProblems(where, field(tsconfig, 'compilerOptions'), layer.dom),
    ...entryProblems(where, Object.keys(entry), exports),
  ];
}

/** A property of a parsed JSON value, or undefined when it has none. */
function field(value: unknown, key: string): unknown {
  return typeof value === 'object' && value !== null
    ? Reflect.get(value, key)
    : undefined;
}

/** The entries of a parsed JSON object; none for anything else. */
function entriesOf(value: unknown): [string, unknown][] {
  return typeof value === 'object' && value !== null
    ? Object.entries(value)
    : [];
}

/** True for a JSON array holding exactly `items`, in order. */
function isList(value: unknown, items: readonly string[]): boolean {
  return (
    Array.isArray(value) &&
    value.length === items.length &&
    items.every((item, index) => value[index] === item)
  );
}

/** Name, module type, side effects and the source-first entry. */
function manifestProblems(where: string, name: string, manifest: unknown) {
  const expected: [string, unknown][] = [
    ['name', `@kiln/${name}`],
    ['private', true],
    ['type', 'module'],
    ['sideEffects', false],
  ];
  const problems = expected
    .filter(([key, value]) => field(manifest, key) !== value)
    .map(
      ([key, value]) =>
        `[AGENT FIX]: ${where}/package.json must set "${key}": ${JSON.stringify(value)}.`,
    );
  if (field(field(manifest, 'exports'), '.') !== ENTRY) {
    problems.push(
      `[AGENT FIX]: ${where}/package.json must export "." as "${ENTRY}": packages are source-first, so tsx, Vite and tsc read the TypeScript itself.`,
    );
  }
  return problems;
}

/** Only the layer's dependencies, each through workspace:* or the catalog. */
function dependencyProblems(
  where: string,
  manifest: unknown,
  allowed: readonly string[],
) {
  const declared = DEPENDENCY_FIELDS.flatMap((key) =>
    entriesOf(field(manifest, key)),
  );
  return declared.flatMap(([dep, version]) => {
    if (!allowed.includes(dep)) {
      return [
        `[AGENT FIX]: ${where} may not depend on ${dep}; its layer allows ${allowed.join(', ') || 'no dependency'}. Move the code that needs ${dep} into a package whose layer allows it.`,
      ];
    }
    const wanted = dep.startsWith('@kiln/') ? 'workspace:*' : 'catalog:';
    if (version === wanted) return [];
    return [
      `[AGENT FIX]: ${where} must depend on ${dep} as "${wanted}", not ${JSON.stringify(version)}; shared versions are pinned once, in pnpm-workspace.yaml.`,
    ];
  });
}

/** Extends the strict base and compiles src/ alone. */
function tsconfigProblems(where: string, tsconfig: unknown) {
  const problems: string[] = [];
  if (field(tsconfig, 'extends') !== BASE) {
    problems.push(
      `[AGENT FIX]: ${where}/tsconfig.json must extend "${BASE}", which holds the strict flags.`,
    );
  }
  if (!isList(field(tsconfig, 'include'), ['src'])) {
    problems.push(
      `[AGENT FIX]: ${where}/tsconfig.json must include exactly ["src"]; the tests compile in tests/tsconfig.json.`,
    );
  }
  return problems;
}

/** DOM types, and ambient types at all, only for a package of the page. */
function domProblems(where: string, options: unknown, dom: boolean) {
  const lib = field(options, 'lib');
  const types = field(options, 'types');
  const hasDom =
    Array.isArray(lib) &&
    lib.some((name) => String(name).toLowerCase() === 'dom');
  if (dom && !hasDom) {
    return [
      `[AGENT FIX]: ${where} runs in the page: add "DOM" to compilerOptions.lib in its tsconfig.json.`,
    ];
  }
  if (!dom && (hasDom || (types !== undefined && !isList(types, [])))) {
    return [
      `[AGENT FIX]: ${where} must compile without DOM or ambient types: drop compilerOptions.lib and compilerOptions.types from its tsconfig.json, and take what the page offers through a port.`,
    ];
  }
  return [];
}

/** The entry exports exactly the names the contract test lists. */
function entryProblems(
  where: string,
  names: readonly string[],
  expected: readonly string[],
) {
  const sorted = (list: readonly string[]) =>
    [...list].sort((left, right) => left.localeCompare(right)).join(', ');
  if (sorted(names) === sorted(expected)) return [];
  return [
    `[AGENT FIX]: ${where}/src/index.ts exports [${sorted(names)}], but its contract test lists [${sorted(expected)}]. Export what the package's TSDoc promises and list it in tests/contract.test.ts.`,
  ];
}
