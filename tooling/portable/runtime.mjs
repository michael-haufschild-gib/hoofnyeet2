import { pathToFileURL } from 'node:url';
import { local, file } from './source.mjs';
export { data, file } from './source.mjs';
const { register } = local('tsx/esm/api');
const importer = register({
  namespace: 'fury-portable',
  tsconfig: file('games/fury/tsconfig.sim.json'),
});
/** Load a canonical module using the game simulator project settings. */
export const importGameSource = (path) =>
  importer.import(pathToFileURL(file(path)).href, import.meta.url);
/** Kiln replay and hash primitives used by the reference comparison. */
export const core = await importGameSource('packages/core/src/index.ts');
/** The canonical simulator evaluated against the same ordered input tape. */
export const { furySim } = await importGameSource('games/fury/src/sim/def.ts');
/** Read the current meter threshold from the gameplay source. */
export const { specialCost } = await importGameSource(
  'games/fury/src/sim/types/special.ts',
);
/** Directory of recorded Fury input and state hashes. */
export const fixtures = 'games/fury/tests/golden/fury';
/** Checked numeric fixtures from Kiln. */
export const vectors = 'packages/core/tests/fixtures';
/** Trace a mismatch to its first divergent state field. */
export const { statePath } = await importGameSource(
  'packages/testkit/src/index.ts',
);
