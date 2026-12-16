/**
 * Module boundaries, enforced by dependency-cruiser from scripts/verify.sh over
 * the code roots in tooling/gates/manifest.json.
 *
 * Violations that predate a rule are listed in
 * .guardrails/depcruise-known-violations.json and tolerated; anything new fails.
 */

const { shipped } = require('./tooling/gates/manifest.json');

/** Shipped code: the manifest's `shipped` globs as one path regex. */
const SHIPPED = `^(${shipped.map((glob) => glob.replaceAll('*', '[^/]+')).join('|')})/`;

/** Test and build tooling, which shipped code must not import. */
const TOOLING =
  '^(tests|scripts|tooling|lint-rules)/|^(packages|games)/[^/]+/(tests|scripts)/';

/** Modules that make up the headless simulation the node tests and replays run. */
const SIMULATION_CORE =
  '^lib/game/(simulation|run|game-state|content|campaign|routine)\\.ts$|^lib/game/catalogue/';

/** @type {import('dependency-cruiser').IConfiguration} */
module.exports = {
  forbidden: [
    {
      name: 'no-circular',
      severity: 'error',
      comment:
        '[AGENT FIX]: This import closes a dependency cycle. Move the shared piece into a lower module both sides import, or pass it in as a parameter (see .repo-policies/no-premature-abstractions.md).',
      from: {},
      to: { circular: true },
    },
    {
      name: 'no-prototype-imports',
      severity: 'error',
      comment:
        '[AGENT FIX]: Nothing outside prototypes/ may import from it. Promote the spike first: move it into app/ or lib/ with tests, then import it from there (see prototypes/README.md).',
      from: { pathNot: '^prototypes/' },
      to: { path: '^prototypes/' },
    },
    {
      name: 'lib-is-framework-free',
      severity: 'error',
      comment:
        '[AGENT FIX]: lib/ must not import React or app/. Keep game logic in lib/ and render it from app/, as app/fury/fury-arena.tsx drives FurySession in lib/fury/session.ts.',
      from: { path: '^lib/' },
      to: { path: ['^app/', '(^|/)node_modules/react(-dom)?/'] },
    },
    {
      name: 'headless-simulation',
      severity: 'error',
      comment:
        '[AGENT FIX]: The simulation core must not reach pixi.js, even transitively, so node tests and replays stay headless. Emit an event or expose state that the view in lib/fury/view reads instead of importing a drawing module.',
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
        '[AGENT FIX]: Shipped code (app/, lib/, a package or game src/) must not import tests/, scripts/, tooling/, lint-rules/ or a package or game tests/ or scripts/. Move what both need into shipped code.',
      from: { path: SHIPPED },
      to: { path: TOOLING },
    },
    {
      name: 'browser-code-not-to-node',
      severity: 'error',
      comment:
        '[AGENT FIX]: Shipped code (app/, lib/, a package or game src/) runs in the browser and must not import Node built-ins. Do the work in scripts/ at build time, or use the web API equivalent.',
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
  ],
  options: {
    doNotFollow: { path: 'node_modules' },
    exclude: { path: '^(dist|dist-e2e|output|coverage)/' },
    tsPreCompilationDeps: true,
    tsConfig: { fileName: 'tsconfig.json' },
    enhancedResolveOptions: {
      exportsFields: ['exports'],
      conditionNames: ['import', 'require', 'node', 'default', 'types'],
      extensions: ['.ts', '.tsx', '.js', '.mjs', '.cjs', '.json'],
      mainFields: ['module', 'main', 'types', 'typings'],
    },
  },
};
