/**
 * What a game hands the host: its definition (GameDef) and the presenters
 * its scene draws with, and what the host hands them each tick and frame.
 */

import type { BankPolicy } from './settlement.ts';
import type { Catalog } from '@kiln/assets';
import type { CueTable } from '@kiln/audio';
import type {
  DeepReadonly,
  FrameContext,
  GameId,
  Json,
  Machine,
  RunnerOptions,
  SaveSchema,
  Scope,
  Signal,
  SimDef,
  Stream,
  Tier,
  ViewportInfo,
} from '@kiln/core';
import type { ActionMap } from '@kiln/platform';
import type { RenderHost, ScopeLevel } from '@kiln/render';

/** The types one game is made of; a GameDef and its Run are typed by them. */
export interface GameTypes {
  readonly state: unknown;
  readonly action: Json;
  readonly event: { readonly type: string };
  /** What a level starts from; JSON data, as the InputLog header holds it. */
  readonly options: unknown;
  readonly save: unknown;
  readonly ui: unknown;
  readonly command: unknown;
  readonly screen: string;
}

/** Why the host banks a run into the save: a level's end, a death, quitting, or the page hiding. */
export type SettleWhy = 'level' | 'death' | 'quit' | 'hidden';

/**
 * What a sim event means for the run: 'level' (a level was cleared: banked
 * as 'level', and the run plays on), 'death' (banked as 'death'; the run has
 * ended) or 'final' (the run's last level was cleared: banked as 'level';
 * the run has ended).
 */
export type Outcome = 'level' | 'death' | 'final';

/**
 * What moves a game's screens: 'start' when a run starts, 'end' when it
 * ends (Outcome 'death' or 'final'), 'again' at Run.restart (the same
 * level) and 'quit' at Run.dispose.
 */
export type FlowEvent = { readonly type: 'start' | 'end' | 'again' | 'quit' };

/** The container presenters lay out on: the platform's viewport. */
export type Layout = ViewportInfo;

/**
 * What the host needs of a render host: @kiln/render#RenderHost has it all,
 * and so does the testkit's FakeRenderHost, which node tests run on; its
 * scopes need only be Scopes (RenderHost's are GpuScopes).
 */
export interface HostRender extends Pick<
  RenderHost,
  | 'state'
  | 'quality'
  | 'uploads'
  | 'live'
  | 'retryLevel'
  | 'render'
  | 'invalidate'
  | 'govern'
  | 'loaded'
  | 'warm'
  | 'resize'
  | 'fit'
  | 'capture'
  | 'on'
  | 'dispose'
> {
  scope(level: ScopeLevel): Scope;
}

/** Where a tick stands, for Presenter.tick: reused every tick, so read it during the call. */
export interface TickInfo {
  readonly tick: number;
  readonly hz: number;
  /** The tick's index within this frame (0 first). */
  readonly inFrame: number;
  /**
   * The view's stream for `label` at this tick: stream(seed, 'view:' +
   * label, tick, ...keys). Key it by what the draw decides (an event's
   * index, an actor's uid), so a replay draws the same.
   */
  rng(label: string, ...keys: number[]): Stream;
}

/** Where a frame stands, for Presenter.frame: reused every frame. */
export interface FrameInfo extends FrameContext {
  readonly layout: Layout;
  readonly tier: Tier;
  /** Live taps already made since the last whole tick. Draw feedback only, before the sim resolves them. */
  readonly preview: readonly Json[];
  /** True while the run is paused: the picture holds. */
  readonly paused: boolean;
}

/** Plays the game's named cues from a view: once per key, now. */
export interface CuePlayer {
  /** Replays and automatic players leave the device still, even for named effects. */
  readonly suppressHaptics?: boolean;
  play(cue: string, key: string): void;
}

/**
 * What a game's scene is built with. Own what lasts the run in
 * render.scope('run') and what lasts a level in render.scope('level'): the
 * host disposes the level scope at every Again and the run scope, with the
 * presenters, at Run.dispose.
 */
export interface ViewContext<R extends HostRender> {
  readonly render: R;
  readonly cues: CuePlayer;
  readonly layout: Signal<Layout>;
  /** The current level's view seed, the seed of TickInfo.rng. */
  readonly seed: number;
}

/**
 * A view of the game: tick advances its memory from the sim alone
 * (particles, camera trauma, acts keyed by their tick), frame writes Pixi
 * at the frame's alpha. Presenters run in scene order.
 */
export interface Presenter<G extends GameTypes> {
  readonly name: string;
  /** A tick the sim stepped, with the events it raised (a reused list: read it during the call). */
  tick?(
    s: DeepReadonly<G['state']>,
    events: readonly G['event'][],
    t: TickInfo,
  ): void;
  /** An active display callback between paints. Keep clock followers current without moving views or consuming their tick debt. */
  between?(s: DeepReadonly<G['state']>, f: FrameInfo): void;
  /** 'covered' skips automatic redraw. Once every presenter returns
   * 'still' on pause or 'retired' under a final report, the host can
   * release the display listener. Retired scenes finish their clock too. */
  frame(
    s: DeepReadonly<G['state']>,
    f: FrameInfo,
  ): void | 'covered' | 'still' | 'retired';
  /** The container was laid out anew. */
  layout?(l: Layout): void;
  /** The run started over (Again) at `s`. */
  reset?(s: DeepReadonly<G['state']>): void;
  dispose(): void;
}

/**
 * A game as the host runs it (design §3.2). The host loads its groups,
 * steps its sim on its clock, plans its cues, draws its scene, banks the
 * run with settle and keeps the save.
 */
export interface GameDef<
  G extends GameTypes,
  R extends HostRender = HostRender,
> {
  readonly id: GameId;
  readonly sim: SimDef<G['state'], G['action'], G['event'], G['options']>;
  readonly catalog: Catalog;
  /** The load groups a level of `o` needs, in load order. */
  groups(o: G['options']): readonly string[];
  readonly input: ActionMap<G['action']>;
  /**
   * A fresh computer player for each start or restart. Append the actions
   * for this tick in order. The host clears and reuses the batch each tick.
   * Sessions ignore live presses, writes and haptics. A replay takes priority.
   */
  autoplay?(): (state: DeepReadonly<G['state']>, batch: G['action'][]) => void;
  readonly cues: CueTable<G['state'], G['event']>;
  readonly save: SaveSchema<G['save']>;
  /**
   * 'session' starts fresh, keeps Run.save through Again and leaves storage
   * and the boot record untouched. Immediate banking rechecks other tabs
   * before settlement and skips the write delay.
   */
  readonly banking?: BankPolicy<G['save']>;
  /** 'audio': sim time is what the player hears; 'performance': the page clock. */
  readonly clock: 'audio' | 'performance';
  /**
   * How the Runner meets a long frame gap: default DEFAULT_STALL (skip it,
   * dropping its inputs; pause on a longer one or a run of them), or
   * 'play-on' for a game that answers every press (RunnerOptions.stall).
   */
  readonly stall?: RunnerOptions<G['action']>['stall'];
  /** Whether the window losing focus pauses the run: 'pause' (the default) or 'play-on'. */
  readonly blur?: 'pause' | 'play-on';
  readonly flow: Machine<G['screen'], FlowEvent>;
  /** The presenters, in update order; built once per run. */
  scene(ctx: ViewContext<R>): readonly Presenter<G>[];
  /** The UI snapshot of `s`; `prev` itself while nothing shown changed. */
  ui(s: DeepReadonly<G['state']>, prev: G['ui'] | null): G['ui'];
  /** The action an on-screen command becomes, or null to ignore it. */
  command(c: G['command'], s: DeepReadonly<G['state']>): G['action'] | null;
  /**
   * Pure update to the save. A run may be banked more than once ('hidden',
   * then its level's end). Bank only what has not been banked yet.
   */
  settle(
    save: G['save'],
    s: DeepReadonly<G['state']>,
    why: SettleWhy,
  ): G['save'];
  /** True while a quality change would go unnoticed. */
  calm(s: DeepReadonly<G['state']>): boolean;
  /** What a resume token keeps to offer this level again; null once there is none to offer. */
  resume(s: DeepReadonly<G['state']>): Json | null;
  /** What `ev`, raised at state `s`, means for the run; null for most events. */
  outcome(ev: G['event'], s: DeepReadonly<G['state']>): Outcome | null;
}
