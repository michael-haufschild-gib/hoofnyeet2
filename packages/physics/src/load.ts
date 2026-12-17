/**
 * The one way into Rapier: a dynamic import, so bundlers put Rapier and its
 * WebAssembly in a chunk of their own that nothing loads until a game asks
 * for physics.
 */

import type { PhysicsLoader } from './types.ts';

let loading: Promise<PhysicsLoader> | null = null;

/**
 * Loads Rapier's WebAssembly and grows its memory once, then resolves to the
 * world factory. Every call gets the same promise; a failed load (offline,
 * timed out, or a compile error) rejects that promise, and the next call
 * starts a fresh load.
 */
export function loadPhysics(): Promise<PhysicsLoader> {
  loading ??= import('./world.ts')
    .then((rapier) => rapier.startRapier())
    .catch((error: unknown) => {
      loading = null;
      throw error;
    });
  return loading;
}
