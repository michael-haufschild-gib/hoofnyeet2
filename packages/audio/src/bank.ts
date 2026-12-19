/**
 * Decoded sounds (design §3.6): one AudioBuffer per sound, held for every
 * group that decoded it and metered on the budget's 'audio' line of the
 * first of them still holding it. Effects stay while a group holds them;
 * music past the cap goes least recently used first, apart from the tracks
 * pinned (the current, the next and the boss's).
 */

import { decodableCopy } from '@kiln/assets';
import {
  DEVICE_BUDGETS,
  err,
  type MemoryBudget,
  ok,
  type Result,
} from '@kiln/core';
import type { MixBuffer } from './mixer.ts';
import {
  prepareOneShot,
  recordingFormat,
  type RecordingFormat,
} from './recording.ts';

/** What decodes the bank's sounds: an AudioContext, or the testkit's fake. */
export interface DecodeContext {
  decodeAudioData(data: ArrayBuffer): Promise<MixBuffer>;
  createBuffer?(
    channels: number,
    length: number,
    sampleRate: number,
  ): MixBuffer;
}

/** How the bank keeps a sound: an effect for its group's life, music only while it fits or is pinned. */
export type SoundUse = 'effect' | 'music';

/** What a decode is for. */
export interface SoundHold<Group extends string = string> {
  /** The load group whose bytes it counts under. */
  readonly group: Group;
  readonly use: SoundUse;
}

/** The groups holding a sound, in the order they asked for it, and how each uses it. */
type Holders<Group extends string> = Map<Group, SoundUse>;

/** One decoded sound, its holders (the first meters its bytes) and when it was last wanted. */
interface Held<Group extends string> {
  readonly buffer: MixBuffer;
  readonly bytes: number;
  readonly holders: Holders<Group>;
  used: number;
}

/** A decode under way, which the release of the last group wanting it abandons. */
interface Flight<Group extends string> {
  readonly holders: Holders<Group>;
  readonly done: Promise<Result<MixBuffer, string>>;
}

/** Adds the hold to `holders`; a group holding a sound as an effect keeps it so. */
function addHolder<Group extends string>(
  holders: Holders<Group>,
  hold: SoundHold<Group>,
): void {
  if (holders.get(hold.group) !== 'effect') holders.set(hold.group, hold.use);
}

/** The group that meters a sound: the first still holding it. */
function owner<Group extends string>(holders: Holders<Group>): Group | null {
  for (const group of holders.keys()) return group;
  return null;
}

/** An error or rejection reason as one line. */
function reasonOf(reason: unknown): string {
  return reason instanceof Error
    ? `${reason.name}: ${reason.message}`
    : String(reason);
}

/** The decoded sounds of one context. */
export class SoundBank<
  Sound extends string = string,
  Group extends string = string,
> {
  private readonly context: DecodeContext | null;
  private readonly budget: MemoryBudget<Group>;
  private readonly held = new Map<Sound, Held<Group>>();
  private readonly flights = new Map<Sound, Flight<Group>>();
  private readonly pinned = new Set<Sound>();
  private readonly decoders = new Map<number, OfflineAudioContext>();
  /** A count that orders uses, for least recently used. */
  private clock = 0;

  /** A bank decoding on `context` (none: every decode fails) and metering on `budget`. */
  constructor(context: DecodeContext | null, budget: MemoryBudget<Group>) {
    this.context = context;
    this.budget = budget;
  }

  /**
   * Decodes `sound` from its encoded bytes (AssetLoader.encoded), on a copy,
   * since decodeAudioData takes its input away, and holds it for
   * `hold.group`. A sound decoded already or decoding resolves to that
   * buffer, held for this group too. Never rejects: a failure, or the
   * release of every group wanting it before it finished, is an error value.
   */
  decode(
    sound: Sound,
    bytes: Uint8Array<ArrayBuffer>,
    hold: SoundHold<Group>,
  ): Promise<Result<MixBuffer, string>> {
    const known = this.held.get(sound);
    if (known !== undefined) {
      known.used = ++this.clock;
      addHolder(known.holders, hold);
      return Promise.resolve(ok(known.buffer));
    }
    const flying = this.flights.get(sound);
    if (flying !== undefined) {
      addHolder(flying.holders, hold);
      return flying.done;
    }
    if (this.context === null)
      return Promise.resolve(err(`${sound}: there is no audio context`));
    const format = recordingFormat(bytes);
    const done = this.decodeFile(this.context, bytes, format.rate).then(
      (buffer) => this.landed(sound, flight, buffer, hold, format),
      (reason: unknown) => this.failed(sound, flight, reason),
    );
    const flight: Flight<Group> = {
      holders: new Map([[hold.group, hold.use]]),
      done,
    };
    this.flights.set(sound, flight);
    return done;
  }

  /** Avoid doubling the resident samples. The playback device resamples only audible voices. */
  private async decodeFile(
    context: DecodeContext,
    bytes: Uint8Array<ArrayBuffer>,
    rate: number,
  ) {
    if (
      !rate ||
      typeof OfflineAudioContext !== 'function' ||
      typeof BaseAudioContext !== 'function' ||
      !(context instanceof BaseAudioContext) ||
      (context.sampleRate < 2 * rate && context.sampleRate <= 48_000)
    )
      return context.decodeAudioData(decodableCopy(bytes));

    try {
      let decoder = this.decoders.get(rate);
      if (!decoder) {
        decoder = new OfflineAudioContext(1, 1, rate);
        this.decoders.set(rate, decoder);
      }
      return await decoder.decodeAudioData(decodableCopy(bytes));
    } catch {
      // Some browsers accept the device rate only. The loader's original is still intact.
      return context.decodeAudioData(decodableCopy(bytes));
    }
  }

  /** The decoded buffer of `sound`, marked as used now; null when it is not decoded. */
  buffer(sound: Sound): MixBuffer | null {
    const known = this.held.get(sound);
    if (known === undefined) return null;
    known.used = ++this.clock;
    return known.buffer;
  }

  /** Keeps these music sounds whatever the cap (the current track, the next, the boss's); replaces the last pin. */
  pin(sounds: readonly Sound[]): void {
    this.pinned.clear();
    for (const sound of sounds) this.pinned.add(sound);
    this.trim(null);
  }

  /**
   * Lets go of every sound `group` holds, decoding or decoded, and zeroes
   * its 'audio' line. A sound another group holds stays, its bytes moving to
   * that group's line; one no group holds any more is dropped.
   */
  release(group: Group): void {
    for (const [sound, flight] of this.flights) {
      flight.holders.delete(group);
      if (flight.holders.size === 0) this.flights.delete(sound);
    }
    const heirs = new Set([group]);
    for (const [sound, known] of this.held) {
      const metered = owner(known.holders) === group;
      known.holders.delete(group);
      const next = owner(known.holders);
      if (next === null) this.held.delete(sound);
      else if (metered) heirs.add(next);
    }
    for (const heir of heirs) this.meter(heir);
  }

  /** Decoded bytes held, all groups together. */
  get bytes(): number {
    let total = 0;
    for (const known of this.held.values()) total += known.bytes;
    return total;
  }

  // A device-only decode can expand a whole MP3 bank past the mobile cap.
  // The decoder has already band-limited these samples to the recording.
  // Keep an integral grid at or above that rate, starting at sample zero.
  private compact(buffer: MixBuffer, rate: number): MixBuffer {
    const context = this.context;
    if (
      !rate ||
      buffer.sampleRate <= 44_100 ||
      this.budget.caps.audio > DEVICE_BUDGETS.mobile.audio ||
      !context?.createBuffer ||
      !('sampleRate' in context) ||
      buffer.sampleRate !== context.sampleRate
    )
      return buffer;
    const step = Math.floor(buffer.sampleRate / rate);
    if (step < 2) return buffer;
    const target = buffer.sampleRate / step;
    const length = Math.ceil(buffer.length / step);
    try {
      const kept = context.createBuffer(
        buffer.numberOfChannels,
        length,
        target,
      );
      if (kept.sampleRate !== target || kept.length !== length) return buffer;
      for (let ch = 0; ch < buffer.numberOfChannels; ch++) {
        const src = buffer.getChannelData(ch);
        const dst = kept.getChannelData(ch);
        for (let i = 0; i < dst.length; i++) dst[i] = src[i * step] ?? 0;
      }
      return kept;
    } catch {
      // A decoder can decline a second buffer. Keep the playable original.
      return buffer;
    }
  }

  private landed(
    sound: Sound,
    flight: Flight<Group>,
    decoded: MixBuffer,
    hold: SoundHold<Group>,
    format: RecordingFormat,
  ): Result<MixBuffer, string> {
    if (this.flights.get(sound) !== flight)
      return err(
        `${sound}: its group ${hold.group} was released while it decoded`,
      );
    this.flights.delete(sound);
    const buffer = this.compact(decoded, format.rate);
    if (hold.use === 'effect') prepareOneShot(buffer, format);
    const bytes = buffer.length * buffer.numberOfChannels * 4;
    const { holders } = flight;
    this.held.set(sound, { buffer, bytes, holders, used: ++this.clock });
    const group = owner(holders);
    if (group !== null) this.meter(group);
    this.trim(sound);
    return ok(buffer);
  }

  private failed(
    sound: Sound,
    flight: Flight<Group>,
    reason: unknown,
  ): Result<MixBuffer, string> {
    if (this.flights.get(sound) === flight) this.flights.delete(sound);
    return err(`${sound}: ${reasonOf(reason)}`);
  }

  /** Puts the bytes of the sounds the group meters on its 'audio' line. */
  private meter(group: Group): void {
    let bytes = 0;
    for (const known of this.held.values())
      if (owner(known.holders) === group) bytes += known.bytes;
    this.budget.hold(group, 'audio', bytes);
  }

  /**
   * While the 'audio' line is over its cap, drops the least recently used
   * music neither pinned nor `keep` (the sound just decoded, wanted now).
   */
  private trim(keep: Sound | null): void {
    while (this.budget.used('audio') > this.budget.caps.audio) {
      const victim = this.coldest(keep);
      if (victim === null) return;
      const known = this.held.get(victim);
      this.held.delete(victim);
      const group = known === undefined ? null : owner(known.holders);
      if (group !== null) this.meter(group);
    }
  }

  private coldest(keep: Sound | null): Sound | null {
    let found: Sound | null = null;
    let used = Number.MAX_SAFE_INTEGER;
    for (const [sound, known] of this.held)
      if (
        !this.effect(known) &&
        sound !== keep &&
        !this.pinned.has(sound) &&
        known.used < used
      ) {
        found = sound;
        used = known.used;
      }
    return found;
  }

  /** True when a group holds the sound as an effect, which no cap evicts. */
  private effect(known: Held<Group>): boolean {
    for (const use of known.holders.values()) if (use === 'effect') return true;
    return false;
  }
}
