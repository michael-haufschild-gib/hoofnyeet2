/** The pony rig compiled against every frame its skins draw, for the rig tests. */

import { compileRig, type Rig } from '../../../../packages/rig/src/index';
import { PONY, PONY_FRAMES } from '../../src/rigs/pony';

/** A fresh compile of PONY; throws with every RigError when it does not compile. */
export function compiledPony(): Rig {
  const result = compileRig(PONY, PONY_FRAMES);
  if (!result.ok) throw new Error(JSON.stringify(result.error, null, 2));
  return result.value;
}
