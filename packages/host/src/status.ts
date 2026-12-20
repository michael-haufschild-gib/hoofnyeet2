/**
 * What a run and the host offer the UI: the run's status, its watched
 * values and commands, and the page's one host.
 */

import type { AudioEngine, EngineContext } from '@kiln/audio';
import type { GameId, InputLog, Json, PauseReason, Signal } from '@kiln/core';
import type { Platform } from '@kiln/platform';
import type { GameDef, GameTypes, HostRender } from './game.ts';

/** What failed a run: loading media, a frame, the GPU, or decoding sound. */
export type FailKind = 'asset' | 'frame' | 'gpu' | 'audio';

/**
 * Where a run stands. 'failed' carries whether Retry (Run.restart) can
 * help, and `detail`, the error for logs, not worded for players.
 */
export type RunStatus =
  | { readonly kind: 'booting' | 'running' | 'ended' | 'disposed' }
  | { readonly kind: 'loading'; readonly progress: number }
  | { readonly kind: 'paused'; readonly reasons: readonly PauseReason[] }
  | {
      readonly kind: 'failed';
      readonly error: FailKind;
      readonly retry: boolean;
      readonly detail: string;
    };

/**
 * A level that may be played again after the page died mid-level (iOS
 * jetsam): the game, its rules, the payload of GameDef.resume, and the wall
 * clock time it was written (Date.now() ms).
 */
export interface ResumeToken {
  readonly game: GameId;
  readonly rules: number;
  readonly payload: Json;
  readonly atMs: number;
}

/** Two statuses that read the same. */
export function sameStatus(a: RunStatus, b: RunStatus): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
}

/** One game being played on the host, from loading to dispose. */
export interface Run<G extends GameTypes> {
  readonly status: Signal<RunStatus>;
  /** The UI snapshot (GameDef.ui), once a frame; null until the sim exists. */
  readonly ui: Signal<G['ui'] | null>;
  /**
   * The save after GameDef.settle or another tab's edit. Sessions start
   * fresh and ignore other tabs. Sessions and replays bank only in memory.
   */
  readonly save: Signal<G['save']>;
  /** The screen GameDef.flow is on. */
  readonly screen: Signal<G['screen']>;
  /** Sends an on-screen command (GameDef.command); untimed, it lands on the next frame's tick. */
  command(c: G['command']): void;
  /** Pauses for the player. Between levels, 'loading' holds the Runner but lets the last cue finish. */
  pause(reason?: 'user' | 'loading'): void;
  /**
   * The player's gesture resumes the run and audio once the page is visible
   * and both GPU and assets are ready. Finishing a download with 'loading'
   * clears only the asset hold.
   */
  resume(reason?: 'user' | 'loading'): void;
  /**
   * Again: the run starts over at `o` (the same level), devices and
   * presenters kept; call it in a gesture's handler, as audio resumes
   * inside it. An abandoned live attempt banks 'quit' before loading.
   * A replay refuses options other than its log's.
   */
  restart(o: G['options']): void;
  /** The current level as an InputLog; throws before the first level. */
  log(): InputLog<G['action'], G['options']>;
  /** Banks a live attempt ('quit'), frees the run's scope and leaves status 'disposed'. */
  dispose(): void;
}

/** The page's host: its devices, and the game runs it starts. */
export interface Host<R extends HostRender = HostRender> {
  readonly render: R;
  readonly audio: AudioEngine<EngineContext>;
  readonly platform: Platform;
  /**
   * The token found at boot when the page died mid-level less than
   * RESUME_POLICY.offerMs ago: offer that level again. Null otherwise.
   */
  readonly resumed: ResumeToken | null;
  /**
   * Starts `def` at `o`, live, or replaying `replay` (live input is
   * ignored then, and nothing it banks is stored). A replay must be a log
   * of this game's rules and rate at `o`, else this throws an [AGENT FIX]
   * error and leaves the live run alone. A run still live is disposed
   * first: one at a time.
   */
  start<G extends GameTypes>(
    def: GameDef<G, R>,
    o: G['options'],
    replay?: InputLog<G['action'], G['options']>,
  ): Run<G>;
  /** Disposes the run, the devices and the platform. */
  dispose(): void;
}
