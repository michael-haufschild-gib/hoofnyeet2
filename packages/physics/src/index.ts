/**
 * @kiln/physics: rigid bodies on the deterministic Rapier build, loaded
 * lazily. Layer 1 over @kiln/core; never pixi.js or window. Presentation
 * only: a sim never imports it, and nothing it reports feeds an outcome.
 *
 * - loadPhysics: the only way to Rapier; a dynamic import, so the engine and
 *   its WebAssembly sit in their own chunk, and a failed load can retry.
 * - PhysicsLoader.warmContacts: optional first-use compilation in a browser
 *   worker. Call the returned cleanup when the level closes.
 * - PhysicsLoader.world: a world stepped at a fixed rate, in px, seconds,
 *   radians and kg, with up to MAX_LAYERS named collision layers and a cap
 *   of maxBodies live bodies (bodyBudget gives it per device class and
 *   tier).
 * - PhysicsWorld: spawn, deferred despawn, revolute and fixed joints,
 *   position motors, impulses, sleep, step, read (BODY_STRIDE numbers per
 *   body, allocation-free), contacts, and hash (FNV-1a of the Rapier
 *   snapshot, equal for equal calls in every Node process the tests run).
 *
 * The build serves the WebAssembly as one hashed file through
 * tooling/vite/wasm-asset.ts; Node runs the copy inlined in the package.
 */

export { bodyBudget, MAX_LAYERS } from './options.ts';
export { loadPhysics } from './load.ts';
export {
  BODY_STRIDE,
  type BodyDesc,
  type BodyId,
  type BodyShape,
  type JointDesc,
  type JointId,
  type PhysicsLoader,
  type PhysicsWorld,
  type WorldOptions,
} from './types.ts';
