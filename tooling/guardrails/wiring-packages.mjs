/**
 * The workspace half of the wiring check (tooling/guardrails/check-wiring.mjs):
 * the pnpm catalog pins every shared npm package exactly once, every manifest
 * takes those packages through `catalog:`, workspace packages depend on each
 * other through `workspace:*`, and every package tsconfig extends
 * tsconfig.base.json without switching a strict flag off.
 */

import { existsSync, globSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { PLATFORM_SDK } from '../gates/layering.mjs';
import { readManifest } from '../gates/roots.mjs';
import { subdirectories } from '../gates/scopes.mjs';

/** npm packages the workspace shares; each must be in the catalog (design §1). */
const CATALOG_FLOOR = [
  '@dimforge/rapier2d-deterministic-compat',
  '@playwright/test',
  'fast-check',
  'pixi.js',
  'react',
  'react-dom',
  'tsx',
  'typescript',
];

/** Flags tsconfig.base.json sets to true; a package tsconfig may not turn one off. */
export const BASE_FLAGS = [
  'strict',
  'noUncheckedIndexedAccess',
  'noImplicitOverride',
  'noImplicitReturns',
  'noFallthroughCasesInSwitch',
  'noUnusedParameters',
  'erasableSyntaxOnly',
  'verbatimModuleSyntax',
];

const BASE = 'tsconfig.base.json';
const WORKSPACE = 'pnpm-workspace.yaml';
const DEPENDENCY_FIELDS = [
  'dependencies',
  'devDependencies',
  'peerDependencies',
  'optionalDependencies',
];
const NATIVE = new RegExp(`^${PLATFORM_SDK}`);
const EXACT = /^\d+\.\d+\.\d+$/;

/** The default catalog of pnpm-workspace.yaml under `root`: name to version. */
function readCatalog(root) {
  const path = join(root, WORKSPACE);
  const text = existsSync(path) ? readFileSync(path, 'utf8') : '';
  const block = /^catalog:\n((?:[ \t]+\S.*(?:\n|$))*)/m.exec(text)?.[1] ?? '';
  const pins = block.matchAll(
    /^\s+['"]?([^'":\s]+)['"]?:\s*['"]?([^'"\s#]+)/gm,
  );
  return new Map([...pins].map((match) => [match[1], match[2]]));
}

/** Every problem with the catalog, the manifests and the package tsconfigs. */
export function workspaceProblems(root) {
  const catalog = readCatalog(root);
  const { apps } = readManifest(root);
  return [
    ...catalogProblems(catalog),
    ...appProblems(root, apps),
    ...workspaceGlobProblems(root),
    ...globbed(
      root,
      '{package.json,{packages,games,apps}/*/package.json}',
    ).flatMap((path) => manifestProblems(root, path, catalog)),
    ...globbed(
      root,
      '{packages,apps}/*/{tsconfig.json,tests/tsconfig.json}',
    ).flatMap((path) => tsconfigProblems(root, path)),
  ];
}

/** Sorted repo-relative paths matching `pattern`. */
function globbed(root, pattern) {
  return globSync(pattern, { cwd: root, exclude: ['**/node_modules/**'] }).sort(
    (left, right) => left.localeCompare(right),
  );
}

/** Each shared package is pinned, and pinned to one exact version. */
function catalogProblems(catalog) {
  const missing = CATALOG_FLOOR.filter((name) => !catalog.has(name)).map(
    (name) =>
      `[AGENT FIX]: ${WORKSPACE} \`catalog\` must pin ${name}; every package that uses it reads its version from there.`,
  );
  const loose = [...catalog]
    .filter(([, version]) => !EXACT.test(version))
    .map(
      ([name, version]) =>
        `[AGENT FIX]: ${WORKSPACE} pins ${name} as ${version}; pin an exact version (x.y.z) so every install resolves the same build.`,
    );
  return [...missing, ...loose];
}

function nativeOwner(path, field, name) {
  if (path !== 'apps/mobile/package.json') return false;
  if (field === 'devDependencies') return name === '@capacitor/cli';
  return (
    field === 'dependencies' &&
    /^@capacitor\/(android|app|core|haptics|ios)$/.test(name)
  );
}

/** Shared packages through `catalog:`; a workspace package's own deps only so. */
function manifestProblems(root, path, catalog) {
  const manifest = JSON.parse(readFileSync(join(root, path), 'utf8'));
  const managed = /^(packages|apps)\//.test(path);
  return DEPENDENCY_FIELDS.flatMap((field) =>
    Object.entries(manifest[field] ?? {}).map(([name, spec]) => ({
      field,
      name,
      spec,
    })),
  ).flatMap(({ field, name, spec }) => {
    if (NATIVE.test(name) && !nativeOwner(path, field, name))
      return [
        `[AGENT FIX]: ${path} declares ${name}. Store SDKs require their own platform workspace and cannot ship in the web player or shared code.`,
      ];
    const wanted = wantedSpec(name, managed, catalog);
    if (wanted === null || spec === wanted) return [];
    const fix =
      wanted === 'catalog:' && !catalog.has(name)
        ? `pin it in the ${WORKSPACE} catalog first, then use "catalog:"`
        : `use "${wanted}"`;
    return [
      `[AGENT FIX]: ${path} declares ${name} as ${JSON.stringify(spec)}; ${fix}, so the workspace shares one version.`,
    ];
  });
}

/**
 * The specifier a dependency must use: `workspace:*` for a workspace
 * import, `catalog:` for published libraries shared by packages and apps.
 */
function wantedSpec(name, managed, catalog) {
  if (/^@(kiln|game|app)\//.test(name)) return 'workspace:*';
  if (managed || catalog.has(name)) return 'catalog:';
  return null;
}

/** A package tsconfig extends the base and keeps every strict flag on. */
function tsconfigProblems(root, path) {
  const config = JSON.parse(readFileSync(join(root, path), 'utf8'));
  const extended = config.extends
    ? resolve(root, dirname(path), config.extends)
    : null;
  const problems =
    extended === resolve(root, BASE)
      ? []
      : [
          `[AGENT FIX]: ${path} must extend ${BASE}, where the strict flags live.`,
        ];
  for (const flag of BASE_FLAGS) {
    const value = config.compilerOptions?.[flag];
    if (value !== undefined && value !== true)
      problems.push(
        `[AGENT FIX]: ${path} sets \`"${flag}": ${JSON.stringify(value)}\`. Remove it; ${BASE} turns it on for every package, and the code it reports gets fixed instead.`,
      );
  }
  if (path === 'apps/web/tsconfig.json')
    problems.push(...browserProjectProblems(config, path));
  return problems;
}

/** Keep the browser's ambient types and source coverage independent of the tooling project. */
function browserProjectProblems(config, path) {
  const problems = [];
  const types = config.compilerOptions?.types;
  if (types?.length !== 1 || types[0] !== 'vite/client')
    problems.push(
      `[AGENT FIX]: ${path} must use only vite/client ambient types. Keep Node types in build tooling.`,
    );
  if (!config.include?.includes('src') || config.exclude?.length)
    problems.push(
      `[AGENT FIX]: ${path} must include all of src without exclusions.`,
    );
  return problems;
}

/** A root missing from pnpm silently loses its importer on a fresh install. */
function workspaceGlobProblems(root) {
  const text = readFileSync(join(root, WORKSPACE), 'utf8');
  const entries =
    /^packages:\n((?:[ \t]+- .*(?:\n|$))*)/m.exec(text)?.[1] ?? '';
  const globs = entries
    .split('\n')
    .map((line) => line.trim().slice(2).replace(/['"]/g, ''));
  return ['packages/*', 'games/*', 'apps/*']
    .filter((glob) => !globs.includes(glob))
    .map(
      (glob) => `[AGENT FIX]: ${WORKSPACE} must include ${glob} in packages.`,
    );
}

/** An app needs an entry and a strict project, even when nothing imports it. */
export function appProblems(root, apps) {
  const unknown = subdirectories(root, 'apps')
    .filter((name) => !Object.hasOwn(apps, name))
    .map(
      (name) =>
        `[AGENT FIX]: apps/${name} has no entry in tooling/gates/manifest.json apps. Describe its entry and imports.`,
    );
  return [
    ...unknown,
    ...Object.entries(apps).flatMap(([name, spec]) => {
      const path = `apps/${name}`;
      const files = ['package.json', 'tsconfig.json', spec.entry];
      const missing = files.filter(
        (file) => !existsSync(join(root, path, file)),
      );
      if (missing.length)
        return missing.map(
          (file) =>
            `[AGENT FIX]: ${path}/${file} is missing. Restore the app's workspace, entry and build project.`,
        );
      return appManifestProblems(root, path, spec);
    }),
  ];
}

/** Each player owns its renderer and reaches its game through the workspace entry. */
function appManifestProblems(root, path, spec) {
  const file = path + '/package.json';
  const app = JSON.parse(readFileSync(join(root, file), 'utf8'));
  const required = [`@game/${spec.game}`, ...spec.npm];
  const missing = required.filter((dep) => !app.dependencies?.[dep]);
  if (path === 'apps/mobile' && !app.devDependencies?.['@capacitor/cli'])
    missing.push('@capacitor/cli in devDependencies');
  const expected = '@app/' + path.slice('apps/'.length);
  if (app.name !== expected) missing.push(expected);
  if (app.private !== true) missing.push('private: true');
  if (!app.scripts?.build) missing.push('scripts.build');
  if (!app.scripts?.typecheck) missing.push('scripts.typecheck');
  const extra = Object.keys(app.dependencies ?? {}).filter(
    (name) => !required.includes(name) && !name.startsWith('@kiln/'),
  );
  return [
    ...missing.map(
      (field) =>
        `[AGENT FIX]: ${file} needs ${field} for its local player build.`,
    ),
    ...extra.map(
      (dep) =>
        `[AGENT FIX]: ${file} declares ${dep} outside its app layer. Use only the game and libraries in the manifest and public Kiln entries.`,
    ),
  ];
}
