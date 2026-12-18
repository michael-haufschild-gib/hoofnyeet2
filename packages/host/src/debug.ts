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
