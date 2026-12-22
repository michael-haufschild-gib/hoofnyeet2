/**
 * @kiln/render: the page's one WebGL2 renderer and every GPU resource drawn
 * on it, through context losses. Layer 2 over @kiln/core, @kiln/assets and
 * pixi.js; never audio, physics or platform. It is the only code that
 * creates renderers, render textures, filters or Pixi's tickers.
 *
 * The host:
 * - createRenderHost: probes WebGL2 on a scratch canvas, then makes a
 *   WebGLRenderer on a fresh canvas in the caller's container ('unsupported'
 *   without WebGL2). The host's render() is the frame's render step: it
 *   pumps Pixi's scheduler, uploads, and draws when invalidated; govern()
 *   after it moves the quality tier.
 * - GpuScope (page, game, run, level): an @kiln/core#Scope that restores its
 *   GpuOwners and redraws its render targets after a lost context, keeps
 *   pools, and hands out the one stable texture of each picture.
 * - Losses (RenderEvent, GpuState, RESTORE_POLICY): drawing stops at
 *   'lost'; one macrotask after the browser restores the context, pictures,
 *   owners and targets restore and the gate opens ('restored'); a throw, an
 *   unlinked program or RESTORE_POLICY.deadlineS recreates the renderer on a
 *   fresh canvas ('recreated'); the second failure in a minute is 'failed'.
 * - UploadQueue and UPLOAD_POLICY: a group's pictures reach the GPU from the
 *   loader's bitmaps, at most 4 MB a frame in play, all at once under a
 *   loader; the CpuCopy ('bitmap' or 'encoded') is what restores them.
 *   stageOpening can keep a prop on standby until warm has reserved
 *   space for the opening cast. stageBackdrop accepts one offer per frame.
 * - Budgets: RenderHost.fit meters every scope, picture group and Pixi's
 *   texture pool on the page's @kiln/core#MemoryBudget, evicts the
 *   render side of its plan, and drops a quality tier when the GPU line
 *   stays over. Between large passes, reclaimLargeTargets releases excess
 *   idle render targets and reports how many bytes remain for reuse.
 *   Pass the current renderer to keep desktop targets within budget.
 * - rebuildGroups: call from a target's redraw on detached sprite trees
 *   that the stage does not reach when a renderer is replaced.
 * - Tiers: RenderHost.govern feeds @kiln/core#createGovernor; a tier costs
 *   resolution first (0.85×, 0.7×, then 1 CSS px), then passes (each
 *   pass's mode), then particles (TIER_PARTICLES, which each presenter
 *   applies with ParticleField.setTier); no tier hides a layer.
 *   OS power saving or thermal pressure can temporarily cap detail. Cool
 *   frames ease the limit at calm boundaries, subject to memory caps.
 *
 * What presenters draw with:
 * - RenderHost.layers: the game's named layers in draw order (Layers,
 *   LayerOptions); gameplay layers are checked for placeholders in debug.
 * - definePass, PassHandle, Pass, PassRegistry (RenderHost.passes): filters
 *   written against the shader kit (PASS_VERTEX, PASS_GLSL), drawn 'full',
 *   'cheap' or 'off' by tier; an essential pass is never 'off'.
 *   RenderHost.warm compiles them under the loader. unownedPass is a use
 *   for a view no render host reaches, at one tier, that its caller frees.
 * - Meshes: MESH_VERTEX, the kit's vertex stage for a mesh whose fragment
 *   paints inside unitQuad; warmMesh compiles one before it is shown.
 * - bitmapTexture: the texture of a picture no catalog holds, from the
 *   bitmap @kiln/assets AssetLoader.loadFile decoded. Register it with
 *   RenderHost.trackPicture to meter it and keep encoded copies on phones.
 * - Camera2D (RenderHost.camera, CAMERA_FEEL): the world's placement, trauma
 *   shake and zoom kick, ticked with the sim and applied per frame.
 * - ParticleField: particles in typed arrays, stepped per tick and drawn into
 *   a ParticleContainer without allocating.
 * - Labels (LabelFont from RenderHost.font, LabelStyle, LABEL_FEEL) and Acts:
 *   floating words and short-lived pictures, keyed by the tick they began.
 * - Atlas and gridFrames: named frames of one sheet picture that follow it
 *   as it becomes resident or is evicted.
 * - MAX_BATCH_TEXTURES: the batch cap patched into Pixi (src/pixi-patches.ts).
 */

export { Acts, type FrameTime } from './acts.ts';
export { Atlas, type AtlasFrame, gridFrames } from './atlas.ts';
export { CAMERA_FEEL, Camera2D } from './camera.ts';
export { createRenderHost } from './host.ts';
export { type RenderHost, type RenderHostOptions } from './host-types.ts';
export {
  FONT_WAIT_FRAMES,
  LABEL_FEEL,
  LabelFont,
  type LabelFontSpec,
  Labels,
  type LabelStyle,
  type TickTime,
} from './labels.ts';
export { type LayerOptions, type Layers } from './layers.ts';
export { unitQuad, warmMesh } from './meshes.ts';
export { rebuildGroups, reclaimLargeTargets, UPLOAD_POLICY } from './meter.ts';
export {
  FADE_SHARE,
  ParticleField,
  type ParticleInit,
  TIER_PARTICLES,
} from './particles.ts';
export {
  definePass,
  type Pass,
  type PassHandle,
  type PassMode,
  type PassRegistry,
  type PassSpec,
  type PassUniforms,
  unownedPass,
} from './passes.ts';
export { bitmapTexture, type CpuCopy, type PictureSource } from './pictures.ts';
export {
  ParallaxBackdrop,
  type ParallaxLayer,
  type ParallaxOptions,
  type ParallaxSway,
  type ParallaxUniforms,
} from './parallax/backdrop.ts';
export { MAX_BATCH_TEXTURES } from './pixi-patches.ts';
export { type GpuState, type RenderEvent, RESTORE_POLICY } from './restore.ts';
export {
  type GpuOwner,
  type GpuScope,
  type Pool,
  type ScopeLevel,
  type TargetSpec,
} from './scope.ts';
export { MESH_VERTEX, PASS_GLSL, PASS_VERTEX } from './shader-kit.ts';
export type { UploadQueue } from './uploads.ts';
