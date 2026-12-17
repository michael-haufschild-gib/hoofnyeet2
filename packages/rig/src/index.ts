/**
 * @kiln/rig: skeletal rigs in Spine's data model, written as code or read
 * from JSON. Layer 1: pure code over @kiln/core, with no DOM, no pixi.js and
 * no physics. Units are seconds, px and radians with y pointing down, so a
 * positive rotation turns clockwise on screen.
 *
 * - RigDef and its parts: bones, slots in draw order, skins of attachments,
 *   clips of timelines, IK constraints, sockets and physics bodies, all plain
 *   JSON data referring to each other by name.
 * - parseRigDef reads a RigDef from parsed JSON, checking its form;
 *   compileRig checks what it means (names that resolve, one root first,
 *   no parent cycles, values in range, keys in order, frames the atlas has)
 *   and flattens it into a Rig of index tables. Both report every problem as
 *   a RigError naming its path and the fix.
 * - Pose holds one rig's bone channels, world matrices, attachments, tints
 *   and draw order in typed arrays (POSE_STRIDE numbers per bone, at
 *   LOCAL_OFFSET and WORLD_OFFSET); createPose makes one in the setup pose,
 *   setupPose resets one, a Procedural layer writes one from game input,
 *   by the indexes channelAt, slotAt and attachmentAt resolve once.
 * - Track is one layer of animation as plain JSON data, kept in sim state:
 *   playClip starts a clip on a track (looping or not, at a speed, faded in
 *   over the clip it replaces), advance moves every track one fixed sim
 *   tick and appends the RigEvents passed, each exactly once per pass at
 *   any tick rate, and sample writes the pose the tracks give between ticks
 *   (aheadS = interpolation alpha / hz), from the setup pose up: keys eased
 *   stepped, linear or by a bezier, crossfades within a track, tracks laid
 *   in order by alpha, replacing or additive.
 * - solveIk turns one bone, or a parent and child pair, so the chain's tip
 *   reaches a target in rig space, moving the constraint's target bone
 *   there, blended by a mix; it only turns bones, never stretches them.
 * - solveWorld turns local channels into world matrices by each bone's
 *   inherit mode, the rig placed by a root Affine (IDENTITY_AFFINE at the
 *   origin); solveSocket then reads a socket's matrix, and dumpPose prints
 *   a pose with six decimals for goldens.
 * - composeSkin layers a rig's skins into a Skin (later layers win per slot
 *   and name, as Spine's Skin.addSkin); skinAttachment reads what it shows.
 *
 * One frame: advance the tracks in the sim's step; then sample (or
 * setupPose), Procedural layers, solveIk per constraint, solveWorld with
 * the root, and the view reads the pose.
 */

export { sample } from './clip/sample.ts';
export {
  advance,
  type PlayClipOptions,
  playClip,
  type RigEvent,
  type Track,
} from './clip/track.ts';
export { compileRig } from './compile.ts';
export { solveIk } from './ik/solve.ts';
export { attachmentAt, channelAt, slotAt } from './lookup.ts';
export type {
  Attachment,
  Blend,
  BoneChannel,
  BoneDef,
  ClipDef,
  ClipEvent,
  Curve,
  HullAttachment,
  IkDef,
  Inherit,
  Key,
  PhysicsDef,
  PointAttachment,
  RegionAttachment,
  RigDef,
  RigId,
  SlicedAttachment,
  SlotDef,
  SocketDef,
  Timeline,
} from './def.ts';
export { dumpPose } from './dump.ts';
export type { RigError, RigErrorCode } from './error.ts';
export { parseRigDef } from './parse.ts';
export {
  LOCAL_OFFSET,
  type Pose,
  POSE_STRIDE,
  type Procedural,
  WORLD_OFFSET,
} from './pose.ts';
export type { ClipTable, IkTable, Rig, SocketTable } from './rig.ts';
export { createPose, setupPose } from './setup.ts';
export { composeSkin, type Skin, skinAttachment } from './skin.ts';
export { solveSocket } from './socket.ts';
export { type Affine, IDENTITY_AFFINE, solveWorld } from './world.ts';
