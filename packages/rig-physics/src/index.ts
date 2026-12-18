/**
 * @kiln/rig-physics: rigs of @kiln/rig as ragdolls of @kiln/physics bodies,
 * for presentation only. Layer 3 over @kiln/core, @kiln/rig and
 * @kiln/physics; never pixi.js or the DOM.
 *
 * - Ragdoll.fromPose: every bone with a RigDef.physics entry becomes a
 *   dynamic body (a box or capsule spanning its bone, or its hull
 *   attachment centred on its centre of area), pinned at its origin to the
 *   nearest bone above it with a body by a revolute joint within the
 *   entry's limits. It launches from two poses sampled at consecutive
 *   physics steps, so every body leaves at (now - prev) / dtS whatever the
 *   display rate. RagdollSpec gives the layer, the thickness of boxes and
 *   capsules and the joints' motor.
 * - drive: position motors toward a target pose's joint angles, each
 *   joint's motor scaled by its bone's weight (0 is limp).
 * - readInto: the bodies back into a pose's world matrices, with every
 *   bone carried by its body or the nearest body above it; draw that pose
 *   without solving it again.
 * - detach: a limb's body freed from its parent, as a kick tears it off;
 *   free: every body despawned.
 *
 * Trigonometry is dmath's, so equal poses spawn equal bodies in every
 * engine.
 */

export { Ragdoll, type RagdollSpec } from './ragdoll.ts';
