/**
 * @kiln/rig-pixi: rigs of @kiln/rig drawn with Pixi. Layer 3 over
 * @kiln/core, @kiln/rig, @kiln/render and pixi.js; never physics. View
 * code: it draws the poses it is handed and reads no clock or dice.
 *
 * - RigView: one rig's drawing. Its `view` holds a container per slot,
 *   in the rig's draw order; skin() builds what a composed Skin shows
 *   (regions as sprites anchored at their pivot, sliced limbs as meshes
 *   along their bone; points and hulls draw nothing); apply() draws a
 *   solved Pose each frame, placing every slot at its bone's world matrix,
 *   showing the attachment the pose names, tinting it by the pose's
 *   0xRRGGBBAA and re-sorting only when orderChanged is set (then clearing
 *   it), without allocating; socket() hands out a container that follows a
 *   socket, above every slot. Its scope frees it. ArtLookup is how it
 *   gets the texture of each frame an attachment names.
 * - bake: a picture drawn once through a @kiln/render pass into a render
 *   target its GpuScope owns and redraws after a restore and whenever the
 *   picture swaps in; BakeHost is the part of the render host it draws
 *   with. Pointwise passes can share a scratch size across small pieces.
 *   Fury bakes its pony palette this way.
 *
 * One frame: sample and solve the pose with @kiln/rig (solveWorld last),
 * then RigView.apply(pose).
 */

export { bake, type BakeHost } from './bake.ts';
export { type ArtLookup } from './attachments.ts';
export { RigView } from './rig-view.ts';
