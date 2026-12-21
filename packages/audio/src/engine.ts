/**
 * The audio engine (design §3.6): the page's device, its mixer, applier and
 * decoded sounds in one, made once per page. The host unlocks
 * `engine.device` in each gesture, makes the run's AudioClock over it, and
 * plays the plans of the game's cue table and music through it.
 */

import {
  err,
  type MemoryBudget,
  ok,
  type Result,
  type Signal,
} from '@kiln/core';
import { Applier, type VoiceOutcome } from './applier.ts';
import { SoundBank, type DecodeContext } from './bank.ts';
import {
  type AudioDevice,
  createAudioDevice,
  type DeviceContext,
} from './device.ts';
import { chainLatency } from './latency.ts';
import { type Audibility, type MixContext, Mixer } from './mixer.ts';
import type { Bus, VoicePlan } from './plan.ts';

/** What the engine needs of its context: AudioContext has it all, and so does the testkit's FakeAudioContext. */
export interface EngineContext
  extends DeviceContext, MixContext, DecodeContext {}

/** What applying a plan did, or 'silent': the device is not running, so nothing is played or scheduled. */
export type EngineOutcome = VoiceOutcome | 'silent';

/** The engine's settings: what the AudioEngine constructor takes. */
export interface EngineOptions<C extends EngineContext, Group extends string> {
  /** Makes the page's one context (@kiln/audio#webAudioContext); called once, at once. */
  createContext(): C | null;
  /** Where decoded sounds are metered, on its 'audio' line. */
  readonly budget: MemoryBudget<Group>;
  /** Voices each bus may hold at once, sounding or scheduled. */
  readonly voices: Readonly<Record<Bus, number>>;
  /** Permission to hear the mix, independent of player preferences and the audio clock. */
  readonly audioOutput?: Signal<boolean>;
}

/** The original position survives a canceled plan and its replacement. */
interface GroupNote<Sound extends string> {
  plan: VoicePlan<Sound>;
  readonly delayS: number;
  state: 'deferred' | 'submitted';
}

/** The parts that need a context. */
interface Playback<Sound extends string> {
  readonly mixer: Mixer;
  readonly applier: Applier<Sound>;
}

/**
 * The page's sound. Plans play only while the device runs ('silent'
 * otherwise; plan the music again once it runs). Voices scheduled before a
 * pause wait with the context. If play advances before activation,
 * the first ahead() retires the old effects from the silent graph.
 */
export class AudioEngine<
  C extends EngineContext = AudioContext,
  Sound extends string = string,
  Group extends string = string,
> {
  readonly device: AudioDevice<C>;
  readonly sounds: SoundBank<Sound, Group>;
  /**
   * The mixer chain's delay once chainLatency has measured it on this
   * engine, in seconds; until then voices start uncompensated (await it
   * before the first music cue). A failed measure is an error value, and
   * voices stay uncompensated.
   */
  readonly latency: Promise<Result<number, string>>;
  private readonly playback: Playback<Sound> | null;
  private wake: 'ready' | 'armed' | 'advanced' = 'ready';

  /** The engine over the context `o.createContext` makes; without one every call is silent. */
  constructor(o: EngineOptions<C, Group>) {
    this.device = createAudioDevice(
      () => o.createContext(),
      (quiet) => this.playback?.mixer.fadeDevice(quiet) ?? 0,
    );
    const context = this.device.context;
    this.sounds = new SoundBank<Sound, Group>(context, o.budget);
    if (context === null) {
      this.playback = null;
      this.latency = Promise.resolve(err('there is no audio context'));
      return;
    }
    const output = context.state === 'closed' ? undefined : o.audioOutput;
    const mixer = new Mixer(context, 'live', output?.get());
    this.latency = chainLatency(context.sampleRate).then(
      (latencyS) => {
        mixer.latencyS = latencyS;
        return ok(latencyS);
      },
      (reason: unknown) => err(`chainLatency: ${String(reason)}`),
    );
    const applier = new Applier<Sound>(
      context,
      mixer,
      (sound) => this.sounds.buffer(sound),
      o.voices,
    );
    this.playback = { mixer, applier };
    this.watchDevice(context, mixer, output);
  }

  private watchDevice(context: C, mixer: Mixer, output?: Signal<boolean>) {
    const unwatch = output?.subscribe((allowed) =>
      mixer.allowOutput(allowed, context.state === 'running'),
    );
    // The platform can restart rendering before the next statechange.
    // Arm the rise while the render clock is still frozen.
    this.device.on((state) => {
      if (state === 'closed') unwatch?.();
      if (state === 'running') this.wake = 'ready';
      if (
        state === 'interrupted' ||
        (state === 'suspended' && context.state !== 'running')
      )
        this.armWake();
    });
  }

  // currentTime can advance before resume() resolves. Rearming on the
  // first silent tick would cut an output ramp already being rendered.
  private armWake(): void {
    if (this.wake !== 'ready') return;
    this.wake = 'armed';
    this.playback?.mixer.recoverOutput();
  }

  /** Plays an event cue's voice (planCue), once per key; a tap's answer, planned for a time already heard, starts now. */
  play(plan: VoicePlan<Sound>): EngineOutcome {
    const applier = this.live();
    return applier === null ? 'silent' : applier.play(plan);
  }

  /**
   * Schedule a group of event cues on the ordinary buses. Release affects only
   * accepted plans from this call, even if the same inputs run again after stop.
   * On a continuing timeline, resume(elapsedS) restores only withdrawn or
   * deferred notes still due at or after that position relative to zeroS.
   */
  playGroup(
    plans: readonly VoicePlan<Sound>[],
    zeroS = this.device.context?.currentTime ?? 0,
  ) {
    const owned = this.bookGroup(plans, zeroS);
    const release = () => {
      const silent = this.stopMode() === 'silent';
      for (const note of owned)
        this.playback?.applier.release(note.plan, silent);
      owned.length = 0;
    };
    release.resume = (elapsedS: number) => this.resumeGroup(owned, elapsedS);
    return release;
  }

  private bookGroup(plans: readonly VoicePlan<Sound>[], zeroS: number) {
    const applier = this.live();
    const owned: GroupNote<Sound>[] = [];
    if (!applier && !this.blocked()) return owned;
    for (const item of plans) {
      const delayS = item.whenS - zeroS;
      if (!applier && delayS <= 0) continue;
      const plan = { ...item };
      const result = applier?.play(plan);
      if (!result) owned.push({ plan, delayS, state: 'deferred' });
      else if (result === 'started' || result === 'scheduled')
        owned.push({ plan, delayS, state: 'submitted' });
    }
    return owned;
  }

  private resumeGroup(owned: readonly GroupNote<Sound>[], elapsedS: number) {
    const applier = this.live();
    const context = this.device.context;
    if (!applier || !context) return;
    let now: number | undefined;
    for (const note of owned) {
      if (note.state === 'submitted' && !applier.takeCancelled(note.plan))
        continue;
      note.state = 'submitted';
      const wait = note.delayS - elapsedS;
      if (Math.round(wait * context.sampleRate) < 0) continue;
      now ??= context.currentTime;
      note.plan = { ...note.plan, whenS: now + wait };
      applier.play(note.plan);
    }
  }

  /** Plays this tick's ahead cues, once per key, and stops those that vanished before they start (Applier.ahead). */
  ahead(plans: readonly VoicePlan<Sound>[]): void {
    const live = this.live();
    if (live) return live.ahead(plans);
    // A real pause has no ticks. Once play moves without its renderer,
    // frozen attacks cannot play back on a later activation.
    if (this.wake === 'advanced' || !this.blocked()) return;
    this.armWake();
    this.wake = 'advanced';
    this.playback?.applier.stop('advance');
  }

  private blocked(): boolean {
    return (
      this.device.resumePending &&
      this.device.state === 'suspended' &&
      this.device.context?.state !== 'running'
    );
  }

  /** Plays a track (planMusic): the same key keeps it, another fades it out first, null fades to silence. */
  music(plan: VoicePlan<Sound> | null): EngineOutcome | 'stopped' {
    const applier = this.live();
    if (applier) return applier.music(plan);
    if (plan === null || this.blocked()) this.hushTracks();
    return 'silent';
  }

  /** Release all music with the short fade while effects and the device keep running. */
  hushTracks(): void {
    this.playback?.applier.hushTracks(this.stopMode() === 'silent');
  }

  /** Starts the track again on a new plan after a clock rebase or source switch, crossfading over 20 ms. */
  reseek(plan: VoicePlan<Sound>): EngineOutcome {
    const applier = this.live();
    if (applier) return applier.reseek(plan);
    if (this.blocked()) this.hushTracks();
    return 'silent';
  }

  /** Stops the voices not started yet so they can be planned again (a rebase, a death); returns how many. */
  cancel(): number {
    return this.playback?.applier.cancel() ?? 0;
  }

  /** Stops every voice and the track (Again, quitting) and forgets every key. */
  stop(): void {
    const mode = this.stopMode();
    if (mode === 'silent') this.playback?.mixer.recoverOutput('retired');
    this.playback?.applier.stop(mode);
  }

  private stopMode() {
    // A platform interruption can freeze or restart rendering before statechange.
    const renderer = this.device.context?.state;
    if (renderer === 'suspended' || renderer === 'interrupted') return 'silent';
    const state = this.device.state;
    if (state !== 'suspended' && state !== 'interrupted') return 'change';
    return this.playback?.mixer.drained ? 'silent' : 'pause';
  }

  /** Mutes a bus or brings it back without interrupting the music duck. */
  mute(bus: Bus, to: Audibility): void {
    if (!this.playback) return;
    const { mixer, applier } = this.playback;
    if (mixer.isMuted(bus) === (to === 'muted')) return;
    // A second handoff may have happened while music was inaudible.
    const quiet = bus === 'music' ? applier.finishFadingTracks() : 0;
    mixer.mute(bus, to, quiet);
  }

  /** Stops everything, disconnects the graph and closes the device. */
  async dispose(): Promise<void> {
    this.stop();
    await this.device.close();
    this.playback?.applier.disconnect();
    this.playback?.mixer.dispose();
  }

  /** The applier while the device runs. */
  private live(): Applier<Sound> | null {
    return this.device.state === 'running' &&
      this.device.context?.state === 'running'
      ? (this.playback?.applier ?? null)
      : null;
  }
}
