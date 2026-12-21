/**
 * The layering rules of design section 2, built from tooling/gates/manifest.json
 * when .dependency-cruiser.cjs loads: which packages a package or its tests may
 * import, which npm packages it must declare, which files outside a package
 * may import it (only its package.json exports), what a game's folders may
 * reach, and where pixi.js, Rapier, React and the testkit may be imported.
 * The legacy tree (manifest `legacy`) is not scoped by them; a manifest
 * exemption for a rule leaves that one file out of its `from`.
 */

import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  exemptFiles,
  globsOf,
  pathPattern,
  subdirectories,
} from './scopes.mjs';

/** Resolve package exports identically during architecture and affected-test checks. */
export const WORKSPACE_RESOLVE = {
  exportsFields: ['exports'],
  conditionNames: ['import', 'require', 'node', 'default', 'types'],
  extensions: ['.ts', '.tsx', '.js', '.mjs', '.cjs', '.json'],
  mainFields: ['module', 'main', 'types', 'typings'],
};

/** Electron is provided by the desktop executable, never the dependency tree. */
export const WORKSPACE_BUILTINS = { add: ['electron'] };

const PIXI = '(^|/)node_modules/pixi\\.js/';
const RAPIER = '(^|/)node_modules/@dimforge/';
const REACT = '(^|/)node_modules/react(-dom)?/';

/**
 * Every layering rule for the repository at `root`, each with its manifest
 * exemptions left out of its `from`.
 */
export function layeringRules(root, manifest) {
  const context = {
    root,
    manifest,
    shipped: patterns(manifest.shipped.map((path) => `${path}/**`)),
    legacy: patterns(manifest.legacy.map((path) => `${path}/**`)),
  };
  const rules = [
    ...packageRules(context),
    ...publicEntryRules(context),
    ...gameRules(context),
    ...appRules(context),
    ...confinedRules(context),
    testkitRule(context),
  ];
  return rules.map((entry) =>
    withExemptions(entry, exemptFiles(manifest, entry.name)),
  );
}

/** The rule with `files` added to its `from.pathNot`. */
function withExemptions(entry, files) {
  if (files.length === 0) return entry;
  const pathNot = [entry.from.pathNot ?? []].flat();
  return {
    ...entry,
    from: { ...entry.from, pathNot: [...pathNot, ...patterns(files)] },
  };
}

/** Anchored regex sources for globs. */
function patterns(globs) {
  return globs.map(pathPattern);
}

/** One alternation regex group for distinct names. */
function names(list) {
  const escaped = [...new Set(list)].map((name) =>
    name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'),
  );
  return `(${escaped.join('|')})`;
}

/** The globs not already inside another `dir/**` glob of the list. */
function outermost(globs) {
  const trees = globs
    .filter((glob) => glob.endsWith('/**'))
    .map((glob) => glob.slice(0, -2));
  return [...new Set(globs)].filter(
    (glob) =>
      !trees.some((tree) => glob !== `${tree}**` && glob.startsWith(tree)),
  );
}

/** A rule in this module's shape: an error with an [AGENT FIX] comment. */
function rule(name, comment, from, to) {
  return {
    name,
    severity: 'error',
    comment: `[AGENT FIX]: ${comment}`,
    from,
    to,
  };
}

/** kiln-deps, kiln-tests and kiln-npm for every package. */
function packageRules({ manifest }) {
  return Object.entries(manifest.packages).flatMap(([name, spec]) => [
    rule(
      `kiln-deps-${name}`,
      `packages/${name}/src may import only the packages its manifest entry lists (${spec.deps.join(', ') || 'none'}). Import a lower layer instead, or move the shared code down a layer; never add a dependency upward.`,
      { path: `^packages/${name}/src/` },
      {
        path: '^packages/',
        pathNot: `^packages/${names([name, ...spec.deps])}/`,
      },
    ),
    rule(
      `kiln-tests-${name}`,
      `A package's tests may import the package, its manifest deps and @kiln/testkit only. Test another package's behaviour in that package's tests.`,
      { path: `^packages/${name}/tests/` },
      {
        path: '^packages/',
        pathNot: `^packages/${names([name, ...spec.deps, 'testkit'])}/`,
      },
    ),
    npmRule(`packages/${name}`, name, spec.npm),
  ]);
}

/**
 * Every npm import under `directory`, its tests aside, is declared in its own
 * package.json. Tests take their tooling (node:test helpers, fast-check,
 * Playwright) from the root devDependencies, as the package contract allows
 * no dev dependency the layer does not.
 */
function npmRule(directory, name, allowed) {
  const layer = allowed
    ? ` Its layer allows: ${allowed.join(', ') || 'no npm package'}.`
    : '';
  return rule(
    `kiln-npm-${name}`,
    `Declare every npm package ${directory} imports in its own package.json (\`catalog:\` for shared packages, pinned in pnpm-workspace.yaml).${layer}`,
    { path: `^${directory}/`, pathNot: `^${directory}/tests/` },
    { dependencyTypes: ['npm-no-pkg', 'npm-unknown'] },
  );
}

/** Outside a package, only the files its package.json exports may be imported. */
function publicEntryRules({ root, manifest }) {
  return Object.keys(manifest.packages).flatMap((name) => {
    const entries = exportedFiles(root, name);
    if (entries === null) return [];
    return [
      rule(
        `public-entry-only-${name}`,
        `Import @kiln/${name} through its package.json exports (${entries.join(', ')}), never a file inside it. Export what you need from the entry if it is part of the package's contract.`,
        { pathNot: `^packages/${name}/` },
        {
          path: `^packages/${name}/`,
          pathNot: entries.map((file) =>
            pathPattern(`packages/${name}/${file}`),
          ),
        },
      ),
    ];
  });
}

/** Files the package's exports point at, or null when it has no package.json. */
function exportedFiles(root, name) {
  const path = join(root, 'packages', name, 'package.json');
  if (!existsSync(path)) return null;
  const exports = JSON.parse(readFileSync(path, 'utf8')).exports ?? {};
  const targets =
    typeof exports === 'string'
      ? [exports]
      : Object.values(exports).flatMap(targetsOf);
  return [
    ...new Set(targets.map((target) => target.replace(/^\.\//, ''))),
  ].sort((left, right) => left.localeCompare(right));
}

/** The file paths inside one exports value (a string or a conditions object). */
function targetsOf(value) {
  if (typeof value === 'string') return [value];
  return Object.values(value ?? {}).flatMap(targetsOf);
}

/** Engine, isolation, folder and npm rules for games/. */
function gameRules({ root, manifest }) {
  const folders = Object.entries(manifest.games.folders);
  const below = folders
    .map(([folder]) => folder)
    .filter((folder) => folder !== 'ui');
  return [
    rule(
      'engine-not-to-games',
      'Packages are the engine and never import a game or the app. Pass game specifics in through the package API (a definition, a callback, a port).',
      { path: '^packages/' },
      { path: '^(games|apps?)/' },
    ),
    rule(
      'games-isolated',
      'A game imports only its own files and packages. Move code two games share into a package.',
      { path: '^games/([^/]+)/' },
      { path: '^games/', pathNot: '^games/$1/' },
    ),
    ...folders
      .filter(([, spec]) => spec.deps)
      .map(([folder, spec]) => folderRule(folder, spec)),
    rule(
      'no-ui-below',
      "Only a game's src/ui renders React. Sim, rigs, content, view, audio and save never import src/ui or react; publish what the UI needs from below and let ui read it.",
      { path: `^games/([^/]+)/src/${names(below)}/` },
      { path: ['^games/$1/src/ui/', REACT] },
    ),
    ...subdirectories(root, 'games').map((game) =>
      npmRule(`games/${game}`, game, null),
    ),
    rule(
      'ui-reads-snapshots',
      "A game's src/ui reads snapshots and sends commands; it never imports src/view or pixi.js. Expose what the screen needs through the game's ui state.",
      { path: '^games/([^/]+)/src/ui/' },
      { path: ['^games/$1/src/view/', PIXI] },
    ),
  ];
}

/**
 * Store SDKs need a platform owner before entering the workspace. The same
 * package names are checked in manifests, including development dependencies.
 */
export const PLATFORM_SDK =
  '(?:electron|@electron|steamworks\\.js|@capacitor|@rbxts|roblox-ts)(?:/|$)';

/** A shell can select a game and services, never another shell's implementation. */
function appRules({ manifest, shipped }) {
  return [
    rule(
      'games-not-to-apps',
      'Games receive platform services at their entry. Keep shell imports in the app.',
      { path: '^games/' },
      { path: '^apps/' },
    ),
    rule(
      'apps-isolated',
      'An app imports its own source, game and Kiln entries. Move common gameplay into the game.',
      { path: '^apps/([^/]+)/' },
      { path: '^apps/', pathNot: '^apps/$1/' },
    ),
    rule(
      'platform-sdk-confined',
      'Keep native SDKs in their owning platform app. Browser and shared code accept typed services.',
      { path: shipped, pathNot: '^apps/mobile/src/' },
      { path: ['^electron$', `(^|/)node_modules/${PLATFORM_SDK}`] },
    ),
    rule(
      'mobile-bridge-only',
      'Mobile code can import only the Capacitor runtime and the device plugins it uses.',
      { path: '^apps/mobile/src/' },
      {
        path: ['^electron$', `(^|/)node_modules/${PLATFORM_SDK}`],
        pathNot: '(^|/)node_modules/@capacitor/(app|core|haptics)/',
      },
    ),
    rule(
      'desktop-runtime-owner',
      'Access the Electron runtime only at desktop launch or from the sandbox preload.',
      { pathNot: '^apps/desktop/main/(index|preload)\\.mjs$' },
      { path: '^electron$' },
    ),
    rule(
      'desktop-launcher-closed',
      'The privileged launcher can load only its own files and platform built-ins.',
      { path: '^apps/desktop/main/' },
      { pathNot: '^apps/desktop/main/', dependencyTypesNot: ['core'] },
    ),
    rule(
      'player-not-to-launcher',
      'Use typed services from the sandbox bridge in the player.',
      { path: shipped },
      { path: '^apps/desktop/main/' },
    ),
    ...Object.entries(manifest.apps).flatMap(([name, app]) => [
      npmRule(`apps/${name}`, `app-${name}`, app.npm),
      rule(
        `app-game-${name}`,
        `Import @game/${app.game} through its entry. Keep game internals inside that game.`,
        { path: `^apps/${name}/` },
        {
          path: '^games/',
          pathNot: pathPattern(`games/${app.game}/src/index.ts`),
        },
      ),
    ]),
  ];
}

/** The purity rule of one game folder: only its own files and its manifest deps. */
function folderRule(folder, spec) {
  const allowed = spec.deps.map((dep) =>
    dep.includes('/')
      ? `^games/$1/src/${dep}/`
      : `^packages/${dep}/src/index\\.ts$`,
  );
  return rule(
    `${folder}-pure`,
    `A game's src/${folder} is pure: it imports only its own folder and ${spec.deps.join(', ')} (packages through their entry). Take anything else as a parameter from the caller.`,
    { path: `^games/([^/]+)/src/${folder}/` },
    { pathNot: [`^games/$1/src/${folder}/`, ...allowed] },
  );
}

/** pixi.js, Rapier and React stay inside the code that owns them. */
function confinedRules(context) {
  return [
    confined(
      context,
      'pixi-confined',
      PIXI,
      'pixi.js',
      ['view'],
      'Only packages/render, packages/rig-pixi, the testkit and view code (tag view) import pixi.js. Draw through the view layer, or move the drawing there.',
    ),
    confined(
      context,
      'rapier-confined',
      RAPIER,
      '@dimforge/',
      [],
      'Only packages/physics imports Rapier. Use the physics package API instead.',
    ),
    confined(
      context,
      'react-confined',
      REACT,
      'react',
      ['ui'],
      "Only packages/react, the app and a game's src/ui (tag ui) import React. Keep the logic framework-free and render it from the UI.",
    ),
  ];
}

/** One confinement rule: `to` may be imported only by its owners. */
function confined({ root, manifest, legacy }, name, to, npm, tags, comment) {
  const owners = Object.entries(manifest.packages)
    .filter(([, spec]) => spec.npm.some((entry) => entry.startsWith(npm)))
    .map(([pkg]) => `packages/${pkg}/**`);
  const allowed = outermost([...owners, ...globsOf(manifest, tags, root)]);
  return rule(
    name,
    comment,
    { pathNot: [...patterns(allowed), ...legacy] },
    { path: to },
  );
}

/** Shipped code never imports the testkit, tooling or tests. */
function testkitRule({ shipped }) {
  return rule(
    'testkit-dev-only',
    '@kiln/testkit, tooling/ and tests/ are development code; shipped code (lib and every package, game and app src/) never imports them. Move what both need into a shipped package.',
    { path: shipped, pathNot: '^packages/testkit/' },
    { path: ['^packages/testkit/', '^tooling/', '^tests/'] },
  );
}
