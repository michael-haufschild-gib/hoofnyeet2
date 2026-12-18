/**
 * The debug handle, window.__kiln, in DEV and e2e builds only: browser
 * specs and the dev console read the run through it. Production builds
 * drop the code (tooling/build/check-dist.mjs fails on `__kiln` in dist/).
 */

import type { InputLog, Json } from '@kiln/core';
import type { GameTypes } from './game.ts';
import type { Run } from './status.ts';

/** What window.__kiln offers: the run, its state and hash, its log and drops, a press, a capture. */
export interface KilnHandle {
  readonly run: Run<GameTypes>;
  /** The current level's sim state; throws before the first level. */
  state(): unknown;
  /** stateHash of that state. */
  hash(): string;
  log(): InputLog<Json, unknown>;
  /** Inputs the level's Runner dropped: given while paused (the resuming press too) or stamped in a skipped span. */
  dropped(): number;
  /** Presses `action` as the platform would, stamped `atMs` (default now). */
  press(action: Json, atMs?: number): void;
  capture(): Promise<Uint8Array>;
}

declare global {
  interface Window {
    __kiln?: KilnHandle;
  }
}

/** Puts `handle` on window.__kiln (null takes it off), in DEV and e2e builds; elsewhere does nothing. */
export function exposeKiln(handle: KilnHandle | null): void {
  if (!(import.meta.env.DEV || import.meta.env.MODE === 'e2e')) return;
  window.__kiln = handle ?? undefined;
}

/**
 * Adds a game's part to window.__kiln, made by `part` from the handle the
 * host has just put there, in DEV and e2e builds; elsewhere, or with no
 * handle on the page, does nothing.
 */
export function extendKiln(part: (handle: KilnHandle) => object): void {
  if (!(import.meta.env.DEV || import.meta.env.MODE === 'e2e')) return;
  const handle = window.__kiln;
  if (handle) Object.assign(handle, part(handle));
}

/**
 * window.__kilnBoot, the boot request a browser spec leaves on the page
 * before it loads, in DEV and e2e builds; undefined elsewhere. Untrusted:
 * the game checks every field it reads.
 */
export function kilnBoot(): unknown {
  if (!(import.meta.env.DEV || import.meta.env.MODE === 'e2e'))
    return undefined;
  const boot: unknown = Reflect.get(window, '__kilnBoot');
  return boot;
}
