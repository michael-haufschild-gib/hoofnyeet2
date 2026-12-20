/**
 * LiveRun: one game played on the host's devices, from loading through
 * its levels to dispose. Page, device and run events go through
 * hostReducer; the run carries out the effects it returns.
 */

import {
  type InputLog,
  type Json,
  signal,
  type SignalSource,
  stateHash,
} from '@kiln/core';
import { openStore, type Platform, type SaveStore } from '@kiln/platform';
import type { RenderEvent } from '@kiln/render';
import { type BootLog, recordFor } from './boot.ts';
import { type RunClock, runClock } from './clock.ts';
import { CuePlanner } from './cues.ts';
import type { KilnHandle } from './debug.ts';
import type {
  GameDef,
  GameTypes,
  HostRender,
  Layout,
  SettleWhy,
} from './game.ts';
import { actionsOf, assertReplays, Level, ReplayParted } from './level.ts';
import { Holds, type LoadDevices, loadLevel, messageOf } from './loading.ts';
import { FramePump, type RunLevel } from './pump.ts';
import {
  type HostCommand,
  type HostEffect,
  hostReducer,
  type HostState,
  INITIAL_HOST,
  type PlatformEvent,
  statusOf,
} from './reducer.ts';
import { settleSave } from './settlement.ts';
import { Scene } from './scene.ts';
import { type Run, type RunStatus, sameStatus } from './status.ts';

/** What a run plays on: the page's devices, its boot record and wall clock. */
export interface RunDevices<R extends HostRender> extends LoadDevices {
  readonly render: R;
  readonly platform: Platform;
  readonly boot: BootLog;
  /** Wall clock ms (Date.now), for resume tokens. */
  readonly wallMs: () => number;
  /** DEV and e2e: check that the frame phase leaves the sim state alone. */
  readonly debug: boolean;
}

const RENDER_EVENTS: readonly RenderEvent[] = [
  'lost',
  'restored',
  'recreated',
  'failed',
];

/** One game on the host, live or replaying. */
export class LiveRun<
  G extends GameTypes,
  R extends HostRender,
> implements Run<G> {
  readonly status = signal<RunStatus>({ kind: 'booting' }, sameStatus);
  readonly ui: SignalSource<G['ui'] | null> = signal<G['ui'] | null>(null);
  readonly save: SignalSource<G['save']>;
  readonly screen: SignalSource<G['screen']>;
  private readonly layout: SignalSource<Layout>;
  private readonly def: GameDef<G, R>;
  private readonly d: RunDevices<R>;
  private readonly replay: InputLog<G['action'], G['options']> | null;
  private readonly store: SaveStore<G['save']>;
  private readonly clock: RunClock;
  private readonly cues: CuePlanner<G['state'], G['event']>;
  private readonly actions: readonly G['action'][];
  private readonly holds = new Holds();
  private readonly ends: (() => void)[];
  private host: HostState = INITIAL_HOST;
  private progress = 0;
  private playedTicks = 0;
  private disposed = false;
  private loads = new AbortController();
  private level: RunLevel<G> | null = null;
  private pump: FramePump<G, R> | null = null;
  private scene: Scene<G> | null = null;
  private frameEnd: (() => void) | null = null;

  /** Starts loading `def` at `o` on `d`, replaying `replay` when given. */
  constructor(
    def: GameDef<G, R>,
    o: G['options'],
    d: RunDevices<R>,
    replay: InputLog<G['action'], G['options']> | null,
  ) {
    this.def = def;
    this.d = d;
    this.replay = replay;
    this.store = openStore(def.save, d.platform.kv, d.platform.lifecycle);
    this.save = signal(this.store.read());
    this.screen = signal(def.flow.initial);
    this.layout = signal(d.platform.viewport.get());
    this.clock = runClock(def.clock, d.audio.device, d.platform.frames);
    const haptics = replay === null ? d.platform.haptics : null;
    this.cues = new CuePlanner(def.cues, d.audio, haptics, this.clock.place);
    this.actions = actionsOf(def.input);
    this.ends = this.listen();
    // The page can hide while a game prepares its assets before start().
    if (d.platform.lifecycle.visibility === 'hidden')
      this.dispatch({ type: 'life', event: 'hidden' });
    else if (d.audio.device.state === 'suspended') void d.audio.device.resume();
    this.move('start');
    void this.begin(o);
  }

  command(c: G['command']): void {
    const level = this.level;
    if (level === null) return;
    const action = this.def.command(c, level.view);
    if (action !== null) level.input(action, null);
  }

  pause(reason: 'user' | 'loading' = 'user'): void {
    this.dispatch({ type: 'pause', reason });
  }

  resume(reason: 'user' | 'loading' = 'user'): void {
    this.dispatch({ type: 'resume', reason });
  }

  restart(o: G['options']): void {
    if (this.replay !== null) assertReplays(this.def.sim, o, this.replay);
    this.dispatch({ type: 'restart' });
    if (this.disposed || this.host.phase !== 'loading') return;
    this.level = null;
    this.pump?.stop();
    this.d.audio.stop();
    this.d.render.scope('level').dispose();
    void this.begin(o);
  }

  log(): InputLog<G['action'], G['options']> {
    return this.playing().recorder.log();
  }

  dispose(): void {
    if (this.disposed) return;
    if (this.host.phase === 'running') this.settle('quit');
    this.token('clear');
    this.d.platform.input.bind({});
    this.move('quit');
    this.disposed = true;
    this.loads.abort();
    this.store.close();
    for (const end of this.ends) end();
    this.stop();
    this.clock.clock.dispose?.();
    this.d.render.scope('run').dispose();
    this.holds.releaseAll(this.d);
    this.publish();
  }

  /** The debug handle of design §3.2 over this run (DEV and e2e builds only). */
  debug(): KilnHandle {
    return {
      run: this,
      state: () => this.playing().view,
      hash: () => stateHash(this.playing().view, this.def.sim.hash),
      log: () => this.log(),
      dropped: () => this.playing().runner.dropped,
      press: (action, atMs) =>
        this.press(action, atMs ?? this.d.platform.frames.now()),
      capture: () => this.d.render.capture(),
    };
  }

  /** The level being played; throws before the first. */
  private playing(): RunLevel<G> {
    if (this.level === null)
      throw new RangeError(
        '[AGENT FIX]: the run has no level yet; read it once its status has left loading.',
      );
    return this.level;
  }

  /** Subscribes to the page, the devices, the input and other tabs' saves. */
  private listen(): (() => void)[] {
    const { platform, audio, render } = this.d;
    return [
      platform.lifecycle.on((event) => {
        if (event !== 'blur' || this.def.blur !== 'play-on')
          this.dispatch({ type: 'life', event });
      }),
      audio.device.on((state) => this.dispatch({ type: 'audio', state })),
      ...RENDER_EVENTS.map((event) =>
        render.on(event, () => this.dispatch({ type: 'gpu', event })),
      ),
      platform.input.onAction((action, eventMs) => this.press(action, eventMs)),
      platform.input.onPause(() => this.pause()),
      platform.viewport.subscribe((viewport) => this.relayout(viewport)),
      this.store.external((value) => this.save.set(value)),
    ];
  }

  /** Loads level `o`, then plays it; a failure fails the run. */
  private async begin(o: G['options']): Promise<void> {
    this.loads.abort();
    this.loads = new AbortController();
    const signal = this.loads.signal;
    this.progress = 0;
    this.publish();
    const loaded = await loadLevel(this.def.groups(o), this.d, this.holds, {
      signal,
      progress: (share) => {
        this.progress = share;
        this.publish();
      },
    });
    if (signal.aborted || this.disposed) return;
    if (loaded.ok) return this.guard(() => this.play(o));
    const { error, detail } = loaded.error;
    this.dispatch({ type: 'fail', error, retry: error !== 'gpu', detail });
  }

  /** Creates the level's sim and starts drawing it. */
  private play(o: G['options']): void {
    const { render, platform } = this.d;
    const { sim, stall } = this.def;
    const level = new Level(sim, o, this.clock.clock, this.replay, stall);
    this.level = level;
    const pump = this.pump ?? this.build();
    if (this.pump === null) this.pump = pump;
    else this.scene?.reset(level.view);
    render.resize(this.layout.get());
    render.loaded(platform.frames.now());
    this.dispatch({ type: 'loaded' });
    pump.start(level);
    this.frameEnd ??= platform.frames.onFrame((ms) =>
      this.guard(() => this.survive(this.pump?.frame(ms) ?? 0)),
    );
  }

  /** The pump over GameDef.scene's presenters, owned by the run scope. */
  private build(): FramePump<G, R> {
    const seedNow = () => this.level?.seed ?? 0;
    const scope = this.d.render.scope('run');
    const presenters = this.def.scene({
      render: this.d.render,
      cues: {
        play: (cue, key) => {
          if (this.level !== null) this.cues.named(cue, key, this.level.view);
        },
      },
      layout: this.layout,
      get seed() {
        return seedNow();
      },
    });
    const scene = new Scene(
      presenters.map((p) => scope.own(p)),
      this.def.sim.hz,
      this.layout.get(),
    );
    this.scene = scene;
    const { def, cues, ui } = this;
    return new FramePump({
      def,
      platform: this.d.platform,
      render: this.d.render,
      cues,
      scene,
      clock: this.clock.clock,
      ui,
      check: this.d.debug,
      dispatch: (e) => this.dispatch(e),
    });
  }

  /** Runs `work`; a throw fails the run ('frame'), after the next frame was requested. */
  private guard(work: () => void): void {
    try {
      work();
    } catch (reason) {
      this.dispatch({
        type: 'fail',
        error: 'frame',
        retry: !(reason instanceof ReplayParted),
        detail: messageOf(reason),
      });
    }
  }

  /** The reducer's next state and its effects carried out in order, then the status published. */
  private dispatch(e: PlatformEvent | HostCommand): void {
    if (this.disposed) return;
    const [to, effects] = hostReducer(this.host, e);
    // Pauses retain their input for the Runner's drop count. Other screens own the browser defaults.
    if (to.phase !== this.host.phase)
      this.d.platform.input.bind(to.phase === 'running' ? this.def.input : {});
    this.host = to;
    for (const effect of effects) this.apply(effect);
    this.publish();
  }

  private apply(effect: HostEffect): void {
    switch (effect.type) {
      case 'pause':
        return this.level?.runner.pause(effect.reason);
      case 'resume':
        this.pump?.resume();
        // A release delivered to the pause screen cannot finish a chord in play.
        if (this.def.input.chords) this.d.platform.input.bind(this.def.input);
        return this.level?.resume(this.def.input.chords?.cancel);
      case 'audio':
        return this.audio(effect.to);
      case 'settle':
        return this.settle(effect.why);
      case 'flush':
        return this.store.flush();
      case 'token':
        return this.token(effect.to);
      case 'check':
        return this.check();
      case 'stop':
        return this.stop();
      case 'flow':
        return this.move(effect.event);
    }
  }

  private publish(): void {
    this.status.set(
      this.disposed ? { kind: 'disposed' } : statusOf(this.host, this.progress),
    );
  }

  /** Suspends audio, or resumes a device the host suspended or the platform interrupted. */
  private audio(to: 'suspend' | 'resume'): void {
    const { device } = this.d.audio;
    if (to === 'suspend') void device.suspend();
    else if (device.state === 'suspended' || device.state === 'interrupted')
      void device.resume();
  }

  /** Banks the level into the save and stores it; a replay's banking stays in Run.save, for it is not the player's run. */
  private settle(why: SettleWhy): void {
    const level = this.level;
    if (level === null) return;
    const store = this.replay === null ? this.store : null;
    settleSave(store, this.save, this.def.banking, (save) =>
      this.def.settle(save, level.view, why),
    );
  }

  /** Writes the boot record for a resume effect; a replay writes none. */
  private token(to: 'unclean' | 'clean' | 'clear'): void {
    if (this.replay !== null) return;
    const { boot, wallMs } = this.d;
    const payload: Json | null =
      to === 'unclean' && this.level !== null
        ? this.def.resume(this.level.view)
        : null;
    const { id: game, sim } = this.def;
    const token =
      payload === null
        ? null
        : { game, rules: sim.rules, payload, atMs: wallMs() };
    boot.write(recordFor(boot.current, to, token));
  }

  /** After a back-forward restore: a GPU or audio device the browser stopped meanwhile pauses the run. */
  private check(): void {
    const gpu = this.d.render.state;
    if (gpu === 'failed') this.dispatch({ type: 'gpu', event: 'failed' });
    else if (gpu !== 'ready') this.dispatch({ type: 'gpu', event: 'lost' });
    if (this.d.audio.device.state === 'interrupted')
      this.dispatch({ type: 'audio', state: 'interrupted' });
  }

  /** Failure and disposal both stop drawing and sound. */
  private stop(): void {
    this.frameEnd?.();
    this.frameEnd = null;
    this.d.audio.stop();
  }

  private move(event: 'start' | 'end' | 'again' | 'quit'): void {
    this.screen.set(this.def.flow.next(this.screen.get(), { type: event }));
  }

  /** A platform action: the game's own, stamped at `eventMs`. */
  private press(action: Json, eventMs: number): void {
    const known = this.actions.find((candidate) => candidate === action);
    if (known !== undefined) this.level?.input(known, eventMs);
  }

  private relayout(viewport: Layout): void {
    this.layout.set(viewport);
    this.pump?.relayout(viewport);
  }

  /** Counts ticks played, for BootLog.survive. */
  private survive(stepped: number): void {
    this.playedTicks += stepped;
    this.d.boot.survive(this.playedTicks, this.def.sim.hz);
  }
}
