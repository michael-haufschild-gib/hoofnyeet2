/**
 * @kiln/host: Host and Run, the presenter loop, frame stamping, stall
 * handling, the lifecycle reducer, resume tokens and the debug handle
 * (design §3.2-3.3). Layer 4 over @kiln/core, @kiln/assets, @kiln/audio,
 * @kiln/render and @kiln/platform; never React, rig, physics or a game.
 *
 * - prepareHost, PreparedHost: page and audio now, one shared renderer
 *   activation on demand. A failed import can be tried again.
 * - createHost, HostOptions: the page's one host in a game's container,
 *   over webPlatform: budget by device class, loader, render host and audio
 *   engine. assembleHost, HostDevices, openBoot, HostBoot: the same host
 *   over devices already made (fakes in node tests). HOST_VOICES,
 *   FIRST_TIER: its voice caps and starting tiers.
 * - Host, Run, RunStatus, FailKind: one game run at a time, its status,
 *   UI snapshot, save and screen as signals, and its commands (pause,
 *   resume, restart for Again, dispose). The host owns the only frame
 *   listener: each frame steps the Runner on stamped input (per tick:
 *   presenter ticks, cues, outcomes), then the governor, presenter frames,
 *   the UI snapshot and render. A frame that throws fails the run
 *   ('frame') after banking and storing the save; in debug, so does a
 *   frame phase that changed the sim state (checked every 30 frames). A
 *   replay banks into Run.save only, and fails ('frame', no retry) at a
 *   check that parts from its log.
 * - GameDef, GameTypes, Outcome, SettleWhy, FlowEvent: a game as the host
 *   runs it; Outcome says which sim events bank a level or end the run,
 *   banking selects a coalesced write, an immediate edit of the latest
 *   save or a fresh in-memory session that leaves storage untouched.
 *   Autoplay records a computer player's inputs in a session, including
 *   actions that share a simulation tick. A replay uses its own inputs.
 *   Stall and blur say whether a long frame gap or a window losing
 *   focus may pause it ('play-on': never).
 * - Presenter, TickInfo, FrameInfo, ViewContext, Layout, CuePlayer: the
 *   view seam: tick with the sim (TickInfo.rng for view randomness), frame
 *   at the display's alpha. legacyPresenter, LegacyView, LEGACY_MAX_DT:
 *   views updated by elapsed time until they move to tick.
 * - hostReducer, HostState, INITIAL_HOST, PlatformEvent, HostCommand,
 *   HostEffect, HostStep, HostPhase, HostFailure, statusOf: the lifecycle
 *   table, pure (hidden, pagehide, back-forward restores, blur, audio
 *   interruptions, stalls, context loss, outcomes, failures, Again).
 * - ResumeToken, BOOT_SCHEMA, BootRecord, BootPlan, planBoot, RESUME_POLICY: the level
 *   to offer again after the page died mid-level, and the crash loop that
 *   forces tier 3.
 * - PresentationCadence: mobile gameplay and practice each observe every
 *   display callback, then use a whole divisor for the expensive draws.
 * - HostRender: what the host needs of @kiln/render#RenderHost.
 * - KilnHandle, extendKiln, kilnBoot: window.__kiln, published in DEV and
 *   e2e builds only, a game's part added to it, and the boot request a
 *   browser spec leaves in window.__kilnBoot.
 */

export {
  BOOT_SCHEMA,
  type BootPlan,
  type BootRecord,
  planBoot,
  RESUME_POLICY,
} from './boot.ts';
export { PresentationCadence } from './cadence.ts';
export { extendKiln, type KilnHandle, kilnBoot } from './debug.ts';
export type {
  CuePlayer,
  FlowEvent,
  FrameInfo,
  GameDef,
  GameTypes,
  HostRender,
  Layout,
  Outcome,
  Presenter,
  SettleWhy,
  TickInfo,
  ViewContext,
} from './game.ts';
export {
  assembleHost,
  createHost,
  FIRST_TIER,
  HOST_VOICES,
  type HostBoot,
  type HostDevices,
  type HostOptions,
  PreparedHost,
  openBoot,
  prepareHost,
} from './host.ts';
export { LEGACY_MAX_DT, legacyPresenter, type LegacyView } from './legacy.ts';
export {
  type HostCommand,
  type HostEffect,
  type HostFailure,
  type HostPhase,
  hostReducer,
  type HostState,
  type HostStep,
  INITIAL_HOST,
  type PlatformEvent,
  statusOf,
} from './reducer.ts';
export type { FailKind, Host, ResumeToken, Run, RunStatus } from './status.ts';
