/**
 * @kiln/platform: the page's device ports, the one owner of window,
 * document, storage, navigator and animation frames. Layer 2 over
 * @kiln/core; never pixi.js, audio, render or React.
 *
 * - webPlatform(container, shell?) and Platform: frames (requestAnimationFrame,
 *   stopped while hidden), lifecycle (visibility, focus, pagehide and
 *   back-forward restores), viewport (the container's size, pixel ratio and
 *   safe area, at most once per frame), input, kv (localStorage), haptics,
 *   caps and deviceClass. A shell can supply its own kv and a lifecycle
 *   that also suspends the game. An embedded shell owns storage and lifecycle
 *   exclusively, keeps native Escape and disables vibration. dispose()
 *   detaches all page listeners.
 * - PlatformInput, ActionMap, ActionZone, ZoneRect: gestures delivered
 *   synchronously inside their DOM handler before any action, so audio can
 *   unlock. Keys by KeyboardEvent.code, pause keys, gamepad buttons, mouse
 *   buttons by MouseEvent.button, wheel taps and individual pointers. Drawn
 *   controls can take primary clicks ahead of the mouse binding. Actions
 *   carry the event's timeStamp. Repeats never press, keyboard shortcuts
 *   pass, holds end at blur and pointercancel, and touches at a side edge
 *   cannot swipe the page away.
 * - holdShellControls: blur a covered field, block dialogs and restore
 *   the original focus when the enclosing player returns control.
 * - WheelStrokes: shared scroll taps for gameplay and rehearsal.
 * - InputChords and ActionChords: optional timestamped pairs for live input
 *   and practice, with cancellation on lost contact and last-source lifts.
 * - PadScreen, PadChange and ControllerMirrors: per-device sample stamps
 *   for screens, with matching keyboard echoes recognised in either order.
 * - readProfile hydrates an installed player's synchronous ProfileMirror from
 *   ProfileRecord rows. It reports durable acknowledgements separately through
 *   status() and drain(), serializing ProfileChange writes to a ProfileWriter.
 * - openStore and SaveStore: a SaveSchema's save in memory over a KvPort,
 *   written coalesced (STORE_QUIET_MS) or committed immediately after a
 *   refresh. Pending writes flush when the page hides. Other tabs supply
 *   updates and newer saves are protected.
 * - prefersReducedData: whether the browser asks to avoid extra transfers.
 * - classifyDevice: 'mobile' or 'desktop' from CapsPort, iPadOS included.
 */

export type { ActionMap, ActionZone, ZoneRect } from './actions.ts';
export { ControllerMirrors, InputChords, type ActionChords } from './chords.ts';
export { classifyDevice, prefersReducedData } from './device.ts';
export { holdShellControls } from './cover.ts';
export { WheelStrokes } from './wheel.ts';
export type { PlatformInput } from './input.ts';
export type { PadChange, PadScreen } from './pad.ts';
export { type Platform, webPlatform } from './platform.ts';
export { openStore, type SaveStore, STORE_QUIET_MS } from './store.ts';
export {
  ProfileMirror,
  readProfile,
  type ProfileChange,
  type ProfileRecord,
  type ProfileWriter,
} from './profile.ts';
