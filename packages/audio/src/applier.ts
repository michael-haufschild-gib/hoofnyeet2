/**
 * The applier (design §3.6): plays voice plans on a mixer, holding every
 * voice by its plan's key until it is over. It takes any MixContext, so the
 * browser specs render onsets through it on an OfflineAudioContext.
 */

import {
  type Ducking,
  type Mixer,
  type MixBuffer,
  type MixContext,
  type MixGain,
  type MixSource,
  RENDER_QUANTUM,
} from './mixer.ts';
import { wrapLoop } from './music.ts';
import type { Bus, Priority, VoicePlan } from './plan.ts';

/**
 * What applying a plan did: 'started' (now), 'scheduled' (at its whenS),
 * 'kept' (its key is held already), 'missing' (its sound is not decoded),
 * 'gap' (too soon after a voice of its cue still sounding), 'capped' (its
 * bus is full of voices it may not steal).
 */
export type VoiceOutcome =
  | 'started'
  | 'scheduled'
  | 'kept'
  | 'missing'
  | 'gap'
  | 'capped';

/** Who asked for a voice: an event cue, an ahead cue or the music. */
type Origin = 'event' | 'ahead' | 'music';

/** 'live' until it is stolen, faded out or ended; a 'done' voice keeps its key a while. */
type Life = 'live' | 'done';

/** How a voice comes in: at its gain at once, or faded in (a reseek). */
type Entry = 'cut' | 'fade';

/** One voice and the nodes playing it. */
interface Voice {
  readonly plan: VoicePlan;
  readonly origin: Origin;
  readonly source: MixSource;
  readonly gain: MixGain;
  /** The context time it starts sounding at. */
  readonly startS: number;
  /** One attack keeps its identity across changes to the scheduled mix. */
  readonly duck: Ducking | undefined;
  life: Life;
}

/** A stolen voice fades out over this long. */
const STEAL_FADE_S = 0.005;
/** A reseek crossfades the music over this long. */
const RESEEK_FADE_S = 0.02;
/** A voice's key stays held this long after its start, so a cue planned twice plays once. */
const KEEP_S = 2;

/** The voices of one context, by key. */
export class Applier<Sound extends string = string> {
  private readonly context: MixContext;
  private readonly mixer: Mixer;
  private readonly buffers: (sound: Sound) => MixBuffer | null;
  private readonly caps: Readonly<Record<Bus, number>>;
  private readonly voices = new Map<string, Voice>();
  private readonly withdrawn = new WeakSet<VoicePlan>();
  // A menu can wake a paused graph after Again has already released a track's key.
  private readonly releasing = new Map<Voice, number>();
  private track: Voice | null = null;
  private listedAhead = false;

  /**
   * An applier playing on `mixer` over `context`, taking decoded sounds
   * from `buffers` (SoundBank.buffer), with at most `caps[bus]` voices
   * sounding or scheduled on each bus.
   */
  constructor(
    context: MixContext,
    mixer: Mixer,
    buffers: (sound: Sound) => MixBuffer | null,
    caps: Readonly<Record<Bus, number>>,
  ) {
    this.context = context;
    this.mixer = mixer;
    this.buffers = buffers;
    this.caps = caps;
  }

  /** Plays an event cue's voice, once per key. */
  play(plan: VoicePlan<Sound>): VoiceOutcome {
    return this.add(plan, 'event');
  }

  /** Only the event that owns this plan may release it, even if a later run reused its key. */
  release(plan: VoicePlan<Sound>, silent: boolean) {
    const voice = this.voices.get(plan.key);
    if (voice?.plan !== plan || voice.origin !== 'event') return;
    if (voice.life === 'live') this.drop(plan.key, voice, silent);
  }

  /** Only a bulk cancellation can return a pending voice to its original group. */
  takeCancelled(plan: VoicePlan): boolean {
    return this.withdrawn.delete(plan);
  }

  /**
   * Plays this tick's ahead cues, once per key, and stops before it starts
   * every ahead voice whose key is no longer among them (the attacker was
   * killed or knocked back).
   */
  ahead(plans: readonly VoicePlan<Sound>[]): void {
    // Only a new nonempty list can add future arrivals after an empty
    // one removed them. Finished hits can still hold many keys here.
    if (!this.listedAhead && plans.length === 0) return;
    this.listedAhead = plans.length !== 0;
    for (const plan of plans) this.add(plan, 'ahead');
    const keys = new Set(plans.map((plan) => plan.key));
    const now = this.context.currentTime;
    for (const [key, voice] of this.voices)
      if (voice.origin === 'ahead' && voice.startS > now && !keys.has(key))
        this.drop(key, voice);
  }

  /**
   * Plays a track (planMusic), fading out the one before. The same key
   * again keeps the playing track; null fades it out.
   */
  music(plan: VoicePlan<Sound> | null): VoiceOutcome | 'stopped' {
    const current = this.track;
    if (current !== null && current.plan.key === plan?.key) return 'kept';
    if (current !== null) this.fadeTrack(current);
    if (plan === null) return 'stopped';
    return this.begin(plan, 'music', 'cut');
  }

  /** A quick unmute must not expose an old loop under the next attack. */
  hushTracks(silent = false): void {
    if (!this.track && this.releasing.size === 0) return;
    if (silent) return this.retireSilent((v) => v.origin === 'music');
    this.finishFadingTracks();
    if (this.track !== null) this.withdraw(this.track.plan.key, this.track);
  }

  /** Shorten only outgoing music. Return the last instant its gain reaches zero. */
  finishFadingTracks(): number {
    const quiet =
      this.context.currentTime + this.mixer.releaseLeadS + STEAL_FADE_S;
    let last = 0;
    for (const [voice, end] of this.releasing)
      if (voice.origin === 'music')
        last = Math.max(last, end > quiet ? this.fade(voice) : end);
    return last;
  }

  /**
   * Starts the track again on a new plan of the same cue (after a clock
   * rebase or source switch), crossfading over 20 ms.
   */
  reseek(plan: VoicePlan<Sound>): VoiceOutcome {
    const current = this.track;
    if (current === null) return this.begin(plan, 'music', 'cut');
    if (current.startS > this.context.currentTime) {
      this.drop(current.plan.key, current);
      return this.begin(plan, 'music', 'cut');
    }
    this.fade(current, RESEEK_FADE_S);
    this.track = null;
    return this.begin(plan, 'music', 'fade');
  }

  /**
   * Stops every event and ahead voice that has not started yet and forgets
   * its key, so it can be planned again (a rebase, a death); returns how
   * many. Voices sounding play on.
   */
  cancel(): number {
    const now = this.context.currentTime;
    let stopped = 0;
    for (const [key, voice] of this.voices) {
      const { origin, life, startS } = voice;
      if (origin === 'music' || life === 'done' || startS <= now) continue;
      this.withdraw(key, voice);
      stopped += 1;
    }
    return stopped;
  }

  /**
   * Forget every key and release the music duck. Pause gives the track
   * the same short release as a hit. A graph already suspended at zero
   * can retire even the tails before a menu wakes it. An advancing game
   * keeps only its current song for the music planner to follow or reseek.
   */
  stop(mode: 'change' | 'pause' | 'silent' | 'advance' = 'change'): void {
    const ducked = this.ducks().length > 0;
    const track = mode === 'advance' ? this.track : null;
    if (mode === 'change' || mode === 'pause') this.releaseAll(mode);
    else this.retireSilent((v) => v !== track);
    this.voices.clear();
    this.track = track;
    if (track) this.voices.set(track.plan.key, track);
    if (ducked) this.mixer.duck([]);
  }

  /** A closed context will never reach the remaining sources' scheduled ends. */
  disconnect(): void {
    for (const voice of this.releasing.keys()) this.ended(voice, undefined);
    for (const voice of this.voices.values()) this.ended(voice, undefined);
    this.voices.clear();
  }

  /** Voices live on `bus`, sounding or scheduled. */
  count(bus: Bus): number {
    let n = 0;
    for (const voice of this.voices.values())
      if (voice.life === 'live' && voice.plan.bus === bus) n += 1;
    return n;
  }

  private add(plan: VoicePlan<Sound>, origin: Origin): VoiceOutcome {
    this.prune();
    if (this.voices.has(plan.key)) return 'kept';
    return this.begin(plan, origin, 'cut');
  }

  private begin(
    plan: VoicePlan<Sound>,
    origin: Origin,
    entry: Entry,
  ): VoiceOutcome {
    const buffer = this.buffers(plan.sound);
    if (buffer === null) return 'missing';
    const now = this.context.currentTime;
    const due = Math.max(now, plan.whenS - this.mixer.latencyS);
    if (this.gapped(plan, due)) return 'gap';
    const startS = this.startTime(plan, due, now);
    if (startS === null) return 'capped';
    const source = this.source(plan, buffer);
    const offset = this.offset(plan, startS);
    const gain = this.voiceGain(plan, entry, startS, offset);
    source.connect(gain);
    gain.connect(this.mixer.input(plan.bus));
    const duck =
      plan.duck === undefined
        ? undefined
        : { kind: plan.duck, atS: startS, bus: plan.bus };
    const voice: Voice = {
      plan,
      origin,
      source,
      gain,
      startS,
      duck,
      life: 'live',
    };
    // Short cues keep their deduplication window. Music only needs its key
    // while playing, and a whole decoded track can outlive the fade here.
    source.onended = () =>
      this.ended(voice, origin === 'music' ? plan.key : undefined);
    source.start(startS, offset);
    this.voices.set(plan.key, voice);
    if (origin === 'music') this.track = voice;
    if (plan.duck !== undefined) this.mixer.duck(this.ducks());
    return startS > now ? 'scheduled' : 'started';
  }

  // One burst can steal several splats in the block that replaced their
  // tails. Keep those attacks cancellable even if they stole a slot too.
  // Ambient cues still wait only when first in line to be stolen.
  private lastSlot(plan: VoicePlan<Sound>, now: number): number {
    if (plan.bus !== 'sfx' || plan.priority > 1 || plan.loop !== undefined)
      return now;
    const next = now + RENDER_QUANTUM / this.context.sampleRate;
    if (plan.priority === 1) return plan.max === 1 ? next : now;
    if (this.gapped(plan, next)) return now;
    for (const voice of this.voices.values())
      if (
        voice.life === 'live' &&
        voice.plan.bus === 'sfx' &&
        voice.plan.priority === 0 &&
        voice.startS <= next
      )
        return now;
    return next;
  }

  private voiceGain(
    plan: VoicePlan,
    entry: Entry,
    startS: number,
    offset: number,
  ) {
    const gain = this.context.createGain();
    // Resuming in the middle of a wave needs a splice. Leave fresh attacks intact.
    const joins =
      plan.bus === 'music' && plan.loop !== undefined && offset > plan.loop[0];
    if (entry === 'fade' || joins) {
      const ramp = entry === 'fade' ? RESEEK_FADE_S : STEAL_FADE_S;
      const rise = startS + this.mixer.releaseLeadS;
      gain.gain.value = 0;
      gain.gain.setValueAtTime(0, rise);
      gain.gain.linearRampToValueAtTime(plan.gain, rise + ramp);
    } else gain.gain.value = plan.gain;
    return gain;
  }

  private source(plan: VoicePlan<Sound>, buffer: MixBuffer): MixSource {
    const source = this.context.createBufferSource();
    source.buffer = buffer;
    source.playbackRate.value = plan.rate;
    if (plan.loop !== undefined) {
      source.loop = true;
      [source.loopStart, source.loopEnd] = plan.loop;
    }
    return source;
  }

  /**
   * Where in the buffer a voice starting at `startS` starts: a late loop
   * further in by the time it missed, anything else at offsetS.
   */
  private offset(plan: VoicePlan<Sound>, startS: number): number {
    const missedS = startS - (plan.whenS - this.mixer.latencyS);
    if (plan.loop === undefined || missedS <= 0) return plan.offsetS;
    return wrapLoop(plan.offsetS + missedS * plan.rate, plan.loop);
  }

  /** True when a live voice of the plan's cue starts less than its gap from `startS`. */
  private gapped({ cue, gapS }: VoicePlan<Sound>, startS: number): boolean {
    if (gapS === undefined) return false;
    for (const { life, plan, startS: at } of this.voices.values())
      if (life === 'live' && plan.cue === cue && Math.abs(at - startS) < gapS)
        return true;
    return false;
  }

  /**
   * Makes room for the plan: past its cue's max it steals the cue's oldest
   * voice; on a full bus the oldest voice of the lowest priority below its
   * own. A full bus with no legal steal has no start time.
   */
  private startTime(plan: VoicePlan<Sound>, due: number, now: number) {
    const max = plan.max;
    if (max !== undefined) {
      const same = this.oldest((voice) => voice.plan.cue === plan.cue);
      if (same !== null && same.count >= max)
        this.drop(same.voice.plan.key, same.voice);
    }
    const free = this.caps[plan.bus] - this.count(plan.bus);
    if (free <= 0 && !this.stealBelow(plan.bus, plan.priority)) return null;
    return free <= 1 && due === now && this.caps[plan.bus] > 1
      ? this.lastSlot(plan, now)
      : due;
  }

  /** Steals the oldest voice on `bus` of the lowest priority below `priority`; false when there is none. */
  private stealBelow(bus: Bus, priority: Priority): boolean {
    for (let rank = 0; rank < priority; rank += 1) {
      const lower = this.oldest(
        (voice) => voice.plan.bus === bus && voice.plan.priority === rank,
      );
      if (lower !== null) {
        this.drop(lower.voice.plan.key, lower.voice);
        return true;
      }
    }
    return false;
  }

  /** The oldest live voice passing `test` and how many do. */
  private oldest(test: (voice: Voice) => boolean) {
    let found: Voice | null = null;
    let count = 0;
    for (const voice of this.voices.values()) {
      if (voice.life !== 'live' || !test(voice)) continue;
      count += 1;
      if (found === null || voice.startS < found.startS) found = voice;
    }
    return found === null ? null : { voice: found, count };
  }

  /** A crowded stop can span render quanta. Give each release its own full interval. */
  private fade(voice: Voice, overS = STEAL_FADE_S): number {
    const end = this.mixer.holdGain(voice.gain.gain) + overS;
    this.releaseAt(voice, end);
    return end;
  }

  private releaseAt(voice: Voice, end: number): void {
    voice.source.stop(this.mixer.release(voice.gain.gain, end));
    this.releasing.set(voice, end);
    voice.life = 'done';
  }

  private fadeTrack(voice: Voice): void {
    const now = this.context.currentTime;
    if (voice.startS > now) return this.drop(voice.plan.key, voice);
    this.releaseAt(voice, this.mixer.fadeTrack(voice.gain.gain, now));
    if (this.track === voice) this.track = null;
  }

  /** Fade a live voice. Discard a pending or already silent voice and take back its duck alone. */
  private drop(key: string, voice: Voice, silent = false): void {
    // A render quantum may have passed since the caller selected this voice.
    const now = this.context.currentTime;
    if (!silent && voice.startS <= now) {
      this.fade(voice);
      if (this.track === voice) this.track = null;
      return;
    }
    voice.source.stop(now);
    this.ended(voice, key);
    if (voice.plan.duck !== undefined) this.mixer.duck(this.ducks());
  }

  /**
   * The ducks of every voice held: those not started yet and those started,
   * since a duck once begun runs its hold whatever becomes of its voice.
   */
  private ducks(): Ducking[] {
    const ducks: Ducking[] = [];
    for (const { duck } of this.voices.values())
      if (duck !== undefined) ducks.push(duck);
    return ducks;
  }

  private withdraw(key: string, voice: Voice) {
    this.drop(key, voice);
    // A source that started during cancellation faded out and still holds its key.
    if (!this.voices.has(key)) this.withdrawn.add(voice.plan);
  }

  private releaseAll(mode: 'change' | 'pause') {
    const now = this.context.currentTime;
    if (mode === 'pause') this.hushTracks();
    for (const [key, voice] of this.voices) {
      if (voice.life === 'done') continue;
      if (voice.startS > now) this.withdraw(key, voice);
      else if (voice === this.track && mode === 'change') this.fadeTrack(voice);
      else this.fade(voice);
    }
  }

  private retireSilent(include: (voice: Voice) => boolean) {
    const now = this.context.currentTime;
    for (const voice of this.releasing.keys())
      if (include(voice)) this.retire(voice, now);
    for (const voice of this.voices.values())
      if (voice.life === 'live' && include(voice)) this.retire(voice, now);
  }

  private retire(voice: Voice, now: number): void {
    if (voice.startS > now) this.withdrawn.add(voice.plan);
    voice.source.stop(now);
    this.ended(voice, undefined);
  }

  private ended(voice: Voice, forget: string | undefined): void {
    this.releasing.delete(voice);
    voice.source.onended = null;
    if (this.track === voice) this.track = null;
    if (forget !== undefined && this.voices.get(forget) === voice)
      this.voices.delete(forget);
    voice.source.disconnect();
    voice.gain.disconnect();
    voice.life = 'done';
  }

  /** Forgets the keys of voices over and started more than KEEP_S ago. */
  private prune(): void {
    const before = this.context.currentTime - KEEP_S;
    for (const [key, voice] of this.voices)
      if (voice.life === 'done' && voice.startS < before)
        this.voices.delete(key);
  }
}
