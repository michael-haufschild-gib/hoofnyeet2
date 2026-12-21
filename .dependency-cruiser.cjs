/**
 * Module boundaries, enforced by dependency-cruiser from tooling/verify.sh over
 * the code roots in tooling/gates/manifest.json. The layering rules (packages,
 * games, pixi.js, Rapier, React, the testkit) are built from the manifest when
 * this file loads, by tooling/gates/layering.mjs.
 *
 * Violations that predate a rule are listed in
 * .guardrails/depcruise-known-violations.json and tolerated; anything new fails.
 */

const manifest = require('./tooling/gates/manifest.json');
const {
  layeringRules,
  WORKSPACE_BUILTINS,
  WORKSPACE_RESOLVE,
} = require('./tooling/gates/layering.mjs');

/** Shipped code: the manifest's `shipped` globs as one path regex. */
const SHIPPED = `^(${manifest.shipped.map((glob) => glob.replaceAll('*', '[^/]+')).join('|')})/`;

/** Test and build tooling, which shipped code must not import. */
const TOOLING =
  '^(tests|scripts|tooling)/|^(packages|games|apps)/[^/]+/(tests|scripts)/';

/** Modules that make up the headless simulation the node tests and replays run. */
const SIMULATION_CORE = '^games/[^/]+/src/sim/';

/** @type {import('dependency-cruiser').IConfiguration} */
module.exports = {
  forbidden: [
    {
      name: 'no-circular',
      severity: 'error',
      comment:
        '[AGENT FIX]: This import closes a dependency cycle. Move the shared piece into a lower module both sides import, or pass it in as a parameter (see AGENTS.md).',
      from: {},
      to: { circular: true },
    },
    {
      name: 'no-prototype-imports',
      severity: 'error',
      comment:
        '[AGENT FIX]: Nothing outside prototypes/ may import from it. Promote the spike first: move it into shipped code with tests (a package, game or app src/), then import it from there (see prototypes/README.md).',
      from: { pathNot: '^prototypes/' },
      to: { path: '^prototypes/' },
    },
    {
      name: 'headless-simulation',
      severity: 'error',
      comment:
        '[AGENT FIX]: The simulation core must not reach pixi.js, even transitively, so node tests and replays stay headless. Emit an event or expose state that the game view (games/fury/src/view) reads instead of importing a drawing module.',
      from: { path: SIMULATION_CORE },
      to: {
        path: '(^|/)node_modules/pixi\\.js/',
        reachable: true,
      },
    },
    {
      name: 'production-not-to-tooling',
      severity: 'error',
      comment:
        '[AGENT FIX]: Shipped code (lib/ and every package, game or app src/) must not import tests/, scripts/, tooling/ or workspace tests/ or scripts/. Move what both need into shipped code.',
      from: { path: SHIPPED },
      to: { path: TOOLING },
    },
    {
      name: 'browser-code-not-to-node',
      severity: 'error',
      comment:
        '[AGENT FIX]: Shipped code (lib/ and every package, game or app src/) runs in the browser and must not import Node built-ins. Do the work in scripts/ at build time, or use the web API equivalent.',
      from: { path: SHIPPED },
      to: { dependencyTypes: ['core'] },
    },
    {
      name: 'production-not-to-dev-deps',
      severity: 'error',
      comment:
        '[AGENT FIX]: Shipped code must not import a devDependency; it is absent from production installs. Move the package to dependencies in package.json only if it really ships, otherwise keep the import in tests/ or scripts/.',
      from: { path: SHIPPED },
      to: { dependencyTypes: ['npm-dev'], dependencyTypesNot: ['type-only'] },
    },
    {
      name: 'not-to-unresolvable',
      severity: 'error',
      comment:
        '[AGENT FIX]: This import does not resolve. Fix the path, or add the package to package.json with pnpm add.',
      from: {},
      to: { couldNotResolve: true },
    },
    ...layeringRules(__dirname, manifest),
  ],
  options: {
    doNotFollow: { path: 'node_modules' },
    exclude: { path: '^(dist|dist-e2e|output|coverage)/' },
    tsPreCompilationDeps: true,
    tsConfig: { fileName: 'tsconfig.json' },
    builtInModules: WORKSPACE_BUILTINS,
    enhancedResolveOptions: WORKSPACE_RESOLVE,
  },
};
