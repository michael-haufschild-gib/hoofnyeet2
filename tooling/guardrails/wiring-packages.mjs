/**
 * The workspace half of the wiring check (tooling/guardrails/check-wiring.mjs):
 * the pnpm catalog pins every shared npm package exactly once, every manifest
 * takes those packages through `catalog:`, workspace packages depend on each
 * other through `workspace:*`, and every package tsconfig extends
 * tsconfig.base.json without switching a strict flag off.
 */

import { existsSync, globSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';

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
const EXACT = /^\d+\.\d+\.\d+$/;

/** The default catalog of pnpm-workspace.yaml under `root`: name to version. */
export function readCatalog(root) {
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
  return [
    ...catalogProblems(catalog),
    ...globbed(root, '{package.json,{packages,games}/*/package.json}').flatMap(
      (path) => manifestProblems(root, path, catalog),
    ),
    ...globbed(root, 'packages/*/{tsconfig.json,tests/tsconfig.json}').flatMap(
      (path) => tsconfigProblems(root, path),
    ),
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

/** Shared packages through `catalog:`; a workspace package's own deps only so. */
function manifestProblems(root, path, catalog) {
  const manifest = JSON.parse(readFileSync(join(root, path), 'utf8'));
  const inPackage = path.startsWith('packages/');
  return DEPENDENCY_FIELDS.flatMap((field) =>
    Object.entries(manifest[field] ?? {}),
  ).flatMap(([name, spec]) => {
    const wanted = wantedSpec(name, inPackage, catalog);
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
 * package inside packages/, `catalog:` for a catalog package anywhere and
 * for every npm package inside packages/; null when the manifest chooses.
 */
function wantedSpec(name, inPackage, catalog) {
  if (inPackage && name.startsWith('@kiln/')) return 'workspace:*';
  if (inPackage || catalog.has(name)) return 'catalog:';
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
  return problems;
}
