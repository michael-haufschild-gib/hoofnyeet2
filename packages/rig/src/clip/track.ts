/**
 * Tracks: what a rig is playing, as plain JSON data a sim can keep in its
 * state. playClip starts a clip on a track, crossfading from what it played;
 * advance moves every track one fixed tick and reports the clip events it
 * passed.
 */

import type { ClipTable, Rig } from '../rig.ts';
import { clipOf } from './tables.ts';

/**
 * One layer of animation, as a Spine TrackEntry: `clip` is at `time`
 * seconds of clip time (which keeps counting past the end: a looping clip
 * wraps when sampled, any other holds its last frame) and plays at `speed`
 * times sim time. Until `mix` reaches `mixDuration` (seconds), the clip
 * fades in over `from`, the clip it replaced, which plays on from
 * `fromTime` at its own `fromSpeed` (looping when `fromLoop`), or over
 * the tracks below when `from` is null. `alpha` (0 to 1) weighs the
 * whole track over the tracks below it; an `additive` track adds its bone
 * channels' offsets from the setup pose instead of replacing them.
 * playClip fills one in.
 */
export interface Track {
  clip: string | null;
  time: number;
  speed: number;
  loop: boolean;
  alpha: number;
  additive: boolean;
  from: string | null;
  fromTime: number;
  fromSpeed: number;
  fromLoop: boolean;
  mix: number;
  mixDuration: number;
}

/**
 * A clip event that playback passed: event `name` at `t` seconds into
 * `clip`, playing on track `track`.
 */
export interface RigEvent {
  readonly track: number;
  readonly clip: string;
  readonly name: string;
  readonly t: number;
}

/**
 * How playClip starts a clip: looping or not (false when absent), at
 * `speed` times real time (1 when absent, 0 or more), fading in over
 * `mixDuration` seconds (0 when absent: at once).
 */
export interface PlayClipOptions {
  readonly loop?: boolean;
  readonly speed?: number;
  readonly mixDuration?: number;
}

/** Tracks a rig may play at once. */
const MAX_TRACKS = 32;

/** A track playing nothing, at full weight, replacing. */
function emptyTrack(): Track {
  return {
    clip: null,
    time: 0,
    speed: 1,
    loop: false,
    alpha: 1,
    additive: false,
    from: null,
    fromTime: 0,
    fromSpeed: 1,
    fromLoop: false,
    mix: 0,
    mixDuration: 0,
  };
}

/** True for a finite number of 0 or more. @hot */
function isAmount(value: number): boolean {
  return Number.isFinite(value) && value >= 0;
}

/** Throws unless `value` is a finite number of 0 or more. */
function checkAmount(value: number, what: string, fix: string): void {
  if (isAmount(value)) return;
  throw new RangeError(`${what} is ${value}: ${fix}`);
}

function refuseSpeed(i: number, field: string, value: number): never {
  throw new RangeError(
    `tracks[${i}].${field} is ${value}: play at 0 (held) or faster.`,
  );
}

/** Drops the outgoing clip of a finished or cut fade. */
function dropFrom(track: Track): void {
  track.from = null;
  track.fromTime = 0;
  track.fromSpeed = 1;
  track.fromLoop = false;
}

function checkTrackIndex(i: number): void {
  if (Number.isInteger(i) && i >= 0 && i < MAX_TRACKS) return;
  throw new RangeError(
    `Track index ${i} is not a whole number from 0 to ${MAX_TRACKS - 1}: number tracks from 0, lowest drawn first.`,
  );
}

/** How far the track's fade has come, 0 to 1; 1 when it does not fade. */
export function mixWeight(track: Track, aheadS: number): number {
  if (!(track.mixDuration > 0)) return 1;
  return Math.min(Math.max((track.mix + aheadS) / track.mixDuration, 0), 1);
}

/**
 * Hands the outgoing clip to the fade: the clip that weighs more now, the
 * playing one unless an unfinished fade still favours `from`.
 */
function handOver(track: Track, mixDuration: number): void {
  if (mixDuration === 0) {
    dropFrom(track);
    return;
  }
  if (track.from !== null && mixWeight(track, 0) < 0.5) return;
  track.from = track.clip;
  track.fromTime = track.time;
  track.fromSpeed = track.speed;
  track.fromLoop = track.loop;
}

/**
 * Starts `clip` from its beginning on track `i` (created, with every track
 * below it, when missing) and returns that track, so a caller can set its
 * alpha or make it additive. With a mixDuration the clip fades in over the
 * one it replaces, which plays on at its own speed, or over the tracks
 * below when the track was empty. A track fades from one clip only, so a
 * fade interrupted past halfway hands over the clip fading in, one before
 * halfway the clip fading out, and the other is dropped at once: the pose
 * jumps by up to half the gap between them. A null clip fades the track
 * out to the tracks below. Throws a RangeError for a track index outside
 * 0..31 or a negative or non-finite speed or mixDuration.
 */
export function playClip(
  tracks: Track[],
  i: number,
  clip: string | null,
  o: PlayClipOptions = {},
): Track {
  checkTrackIndex(i);
  const speed = o.speed ?? 1;
  const mixDuration = o.mixDuration ?? 0;
  checkAmount(speed, 'speed', 'play at 0 (held) or faster.');
  checkAmount(mixDuration, 'mixDuration', 'fade over 0 s (at once) or more.');
  while (tracks.length <= i) tracks.push(emptyTrack());
  const track = tracks[i] ?? emptyTrack();
  handOver(track, mixDuration);
  track.clip = clip;
  track.time = 0;
  track.speed = speed;
  track.loop = o.loop ?? false;
  track.mix = 0;
  track.mixDuration = mixDuration;
  return track;
}

/** Appends `clip`'s events at times in (prev, next] of one pass that starts at `start` s of clip time. */
function raisePass(
  clip: ClipTable,
  track: number,
  start: number,
  prev: number,
  next: number,
  out: RigEvent[],
): void {
  for (const event of clip.events) {
    const at = start + event.t;
    const passed = at > prev || (prev === 0 && at === 0);
    if (passed && at <= next)
      out.push({ track, clip: clip.name, name: event.name, t: event.t });
  }
}

/**
 * Appends the events clip time passed going from `prev` to `next`, in
 * time order: each pass of a looping clip from 0 to its duration raises
 * every event once; a clip that does not loop raises each event once. An
 * event at 0 is raised as playback leaves 0.
 */
function raiseEvents(
  clip: ClipTable,
  loop: boolean,
  track: number,
  prev: number,
  next: number,
  out: RigEvent[],
): void {
  if (!(next > prev) || clip.events.length === 0) return;
  const d = clip.duration;
  if (!loop || d === 0) {
    raisePass(clip, track, 0, prev, next, out);
    return;
  }
  const last = Math.floor(next / d) + 1;
  for (
    let pass = Math.max(Math.floor(prev / d) - 1, 0);
    pass <= last;
    pass += 1
  )
    raisePass(clip, track, pass * d, prev, next, out);
}

/** Moves track `i` on by `dt` seconds, appending its clip's events. */
function advanceTrack(
  r: Rig,
  track: Track,
  i: number,
  dt: number,
  out: RigEvent[],
): void {
  if (!isAmount(track.speed)) refuseSpeed(i, 'speed', track.speed);
  if (!isAmount(track.fromSpeed)) refuseSpeed(i, 'fromSpeed', track.fromSpeed);
  if (track.clip !== null) {
    const clip = clipOf(r.clips, r.id, track.clip);
    const prev = track.time;
    track.time = prev + dt * track.speed;
    raiseEvents(clip, track.loop, i, prev, track.time, out);
  }
  if (track.from !== null) {
    clipOf(r.clips, r.id, track.from);
    track.fromTime += dt * track.fromSpeed;
  }
  track.mix = Math.min(track.mix + dt, track.mixDuration);
  if (track.mix >= track.mixDuration) dropFrom(track);
}

/**
 * Moves every track one tick of a sim stepping `hz` times a second and
 * appends to `out` the events their clips passed, in track order, each
 * track's in time order (it never clears `out`, so several rigs can share
 * one list a tick). Clip time moves by speed / hz (the outgoing clip's by
 * fromSpeed / hz), fades by 1 / hz whatever the speed; a fade that
 * completes drops its `from` clip. Events
 * fall in (time before, time after], so every event is raised exactly once
 * per pass at any tick rate; a clip fading out raises none. Throws a
 * RangeError for a rate that is not above 0, a negative speed, or a clip
 * the rig does not have.
 */
export function advance(
  r: Rig,
  tracks: Track[],
  hz: number,
  out: RigEvent[],
): void {
  if (!(hz > 0 && Number.isFinite(hz)))
    throw new RangeError(
      `hz is ${hz}: advance by the sim's fixed rate, ticks per second above 0.`,
    );
  const dt = 1 / hz;
  for (let i = 0; i < tracks.length; i += 1) {
    const track = tracks[i];
    if (track !== undefined) advanceTrack(r, track, i, dt, out);
  }
}
