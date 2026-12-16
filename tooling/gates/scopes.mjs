/**
 * Where each gate applies, resolved from the tags in
 * tooling/gates/manifest.json. A tag names a kind of code: `pure` (a
 * deterministic function of its inputs), `sim` (a game's simulation), `view`
 * (draws the state it is given), `ui` (React), `legacy-io` (Fury modules
 * that still do their own IO), and `owns-<thing>` (the one place allowed to
 * touch that thing: `owns-gpu`, `owns-audio`, `owns-platform`,
 * `owns-storage`, `owns-fetch`, `owns-debug-handle`). Paths carry tags
 * through `packages.<p>.tags` (its src/), `packages.<p>.files` (single files,
 * once they exist), `games.folders.<f>.tags` (every game's src/<f>/) and
 * `tagged` (transitional paths until they move into packages/ and games/).
 * Three scopes are not tags: `shipped`, `legacy` and `tests` are the
 * manifest fields of those names.
 */

import { existsSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { globSource } from './roots.mjs';

/**
 * Each ast-grep rule's scope: `files` lists the scopes it scans, `ignores`
 * the scopes it skips, `except` literal globs it also skips. Manifest
 * exemptions for the rule are added to its ignores.
 */
export const AST_GREP_SCOPES = {
  'no-inline-style-declarations': { files: ['shipped'] },
  'no-math-random': { files: ['shipped'] },
  'no-non-null-assertion': { files: ['shipped'] },
  'no-raw-fetch': { files: ['shipped'], ignores: ['owns-fetch'] },
  'no-raw-storage': { files: ['shipped'], ignores: ['owns-storage'] },
  'no-raw-string-id': { files: ['shipped'] },
  'no-silent-catch': { files: ['shipped'] },
  'no-type-assertion': { files: ['shipped'] },
  'no-wait-for-timeout': { files: ['tests'] },
  'no-wall-clock-in-simulation': { files: ['legacy', 'sim'] },
  'kiln-pure': { files: ['pure'] },
  'kiln-pure-pow': { files: ['pure'] },
  'kiln-pure-nonfinite': { files: ['pure'] },
  'kiln-sim-class': { files: ['sim'] },
  'kiln-sim-collections': {
    files: ['sim'],
    except: ['games/*/src/sim/types/**'],
  },
  'kiln-view': { files: ['view'] },
  'kiln-gpu-owner': { files: ['shipped'], ignores: ['legacy', 'owns-gpu'] },
  'kiln-audio-owner': {
    files: ['shipped'],
    ignores: ['legacy', 'owns-audio'],
  },
  'kiln-platform-owner': {
    files: ['shipped'],
    ignores: ['legacy', 'owns-platform', 'owns-debug-handle'],
  },
  'kiln-shipped': { files: ['shipped'], ignores: ['legacy'] },
};

/** Tags a transitional file must carry one of, and never two of. */
export const LAYER_TAGS = ['pure', 'view', 'legacy-io'];

/** Scopes that are manifest fields rather than tags: each lists directories. */
export const FIELD_SCOPES = {
  shipped: (manifest) => manifest.shipped,
  legacy: (manifest) => manifest.legacy,
  tests: (manifest) => manifest.tests.dirs,
};

/**
 * Globs of every path in `scope`, in manifest order. A package file tag
 * counts only once the file exists, so no glob names a missing file.
 */
export function scopeGlobs(manifest, scope, root) {
  const field = FIELD_SCOPES[scope];
  if (field) return field(manifest).map((directory) => `${directory}/**`);
  const packages = Object.entries(manifest.packages);
  return [
    ...packages
      .filter(([, spec]) => spec.tags.includes(scope))
      .map(([name]) => `packages/${name}/src/**`),
    ...packages.flatMap(([name, spec]) =>
      Object.entries(spec.files ?? {})
        .filter(([, tags]) => tags.includes(scope))
        .map(([path]) => `packages/${name}/${path}`)
        .filter((path) => existsSync(join(root, path))),
    ),
    ...Object.entries(manifest.games.folders)
      .filter(([, spec]) => spec.tags.includes(scope))
      .map(([folder]) => `games/*/src/${folder}/**`),
    ...(manifest.tagged[scope] ?? []),
  ];
}

/** Every distinct glob of the given scopes, in order. */
export function globsOf(manifest, scopes, root) {
  return unique(scopes.flatMap((scope) => scopeGlobs(manifest, scope, root)));
}

/** Files of the manifest's exemptions from `rule`, sorted. */
export function exemptFiles(manifest, rule) {
  return manifest.exempt
    .filter((entry) => entry.rule === rule)
    .map((entry) => entry.file)
    .sort((left, right) => left.localeCompare(right));
}

/** The `files` and `ignores` globs one ast-grep rule must carry. */
export function astGrepScope(manifest, id, root) {
  const scope = AST_GREP_SCOPES[id];
  return {
    files: globsOf(manifest, scope.files, root),
    ignores: unique([
      ...globsOf(manifest, scope.ignores ?? [], root),
      ...(scope.except ?? []),
      ...exemptFiles(manifest, id),
    ]),
  };
}

/**
 * An anchored regex source for a repository path glob: `dir/**` matches
 * everything below dir/, any other glob exactly one path.
 */
export function pathPattern(glob) {
  if (glob.endsWith('/**')) return `^${globSource(glob.slice(0, -3))}/`;
  return `^${globSource(glob)}$`;
}

/** True when the repo path matches one of `globs` (as pathPattern reads them). */
export function matchesAny(path, globs) {
  return globs.some((glob) => new RegExp(pathPattern(glob)).test(path));
}

/** Names of the directories directly below `path` (relative to `root`), sorted; none when absent. */
export function subdirectories(root, path) {
  const full = join(root, path);
  if (!existsSync(full)) return [];
  return readdirSync(full, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name)
    .sort((left, right) => left.localeCompare(right));
}

/** The array without repeats, first occurrences kept in order. */
function unique(values) {
  return [...new Set(values)];
}
