import {
  attachmentAt,
  channelAt,
  playClip,
  type Pose,
  type Rig,
  sample,
  slotAt,
  type Track,
} from '../../../../../packages/rig/src/index';
import type { PonyFace } from '../../rigs/pony';
import { PONY_KICKS } from '../../rigs/pony-kicks';
import { SPECIAL_TICKS } from '../../sim/combat/special';
import { winningDelay } from './strike';
import { STEP } from '../../sim/tuning';
import type { FuryEvent, FuryState, Side } from '../../sim/types/types';
import { PonyCommand } from './choreography';
import { CONTACT_TIME } from './strike';

type Kick = Extract<FuryEvent, { type: 'kick' | 'super' }>;
type Strike = keyof typeof PONY_KICKS;

/** Opposite taps that share the same loaded contact need both hind legs. */
const SPLIT_TICKS = Math.round(CONTACT_TIME / STEP);
/** Hold an expression long enough to read, even under a continuous barrage. */
const FACE_HOLD = 26;
/** Blend between weight shifts over five ticks. The legs always strike on tick zero. */
const WEIGHT_SHIFT = { mixDuration: 5 * STEP };
const STRIKE = { mixDuration: 0 };
/** Even a late dive or lob sits at least 36 px above a ground attacker. */
const AIR = 32;

/**
 * A combat track follows the tick of its own event. An interruption may
 * happen between draws, so advance the old clip to the new strike before
 * handing it to the crossfade.
 */
class Swing {
  private readonly tracks: Track[];
  private readonly index: number;
  private readonly track: Track;
  private duration = 0;
  private outgoing = 0;
  tick = -120;

  constructor(tracks: Track[]) {
    this.tracks = tracks;
    this.index = tracks.length;
    this.track = playClip(tracks, this.index, null);
  }

  start(clip: Strike, tick: number, fade: boolean) {
    if (tick !== this.tick || !fade) {
      this.seek(tick, 1);
      playClip(this.tracks, this.index, clip, fade ? WEIGHT_SHIFT : STRIKE);
      this.outgoing = this.track.fromTime;
    }
    this.tick = tick;
    this.duration = PONY_KICKS[clip].duration;
    this.track.clip = clip;
  }

  seek(tick: number, weight: number) {
    const t = (tick - this.tick) * STEP;
    const track = this.track;
    if (track.clip === null) return;
    if (t >= this.duration) {
      track.clip = null;
      track.from = null;
      return;
    }
    track.time = t;
    track.mix = t;
    track.fromTime = this.outgoing + t;
    if (t >= track.mixDuration) track.from = null;
    track.alpha = weight * Math.min(1, (this.duration - t) / 0.115);
  }
}

const LEGS = {
  [-1]: {
    high: 'hoofHigh',
    good: 'hoof',
    perfect: 'hoofHook',
    whiff: 'hoofMiss',
  },
  1: { high: 'yeetHigh', good: 'yeet', perfect: 'yeetHook', whiff: 'yeetMiss' },
} as const;

function legStrike(ev: Kick, high: boolean): Strike {
  const leg = LEGS[ev.side];
  if (high) return leg.high;
  return ev.type === 'super' ? leg.perfect : leg[ev.grade];
}

function weightShift(
  ev: Kick,
  high: boolean,
  both: boolean,
  combo: number,
): Strike {
  if (both) return 'splits';
  const hoof = ev.side === -1;
  if (high) return hoof ? 'skyBuck' : 'yeetLift';
  const launch =
    ev.type === 'super' ||
    (ev.grade === 'perfect' && combo > 0 && combo % 3 === 0);
  if (launch) return hoof ? 'flyingHoof' : 'flyingYeet';
  return hoof ? 'buck' : 'yeetBuck';
}

function expression(s: FuryState, ev: Kick, both: boolean): PonyFace {
  if (both) return 'strain';
  if (ev.type === 'super') return s.stop >= 5 ? 'roar' : 'feral';
  if (ev.grade === 'whiff') return missedFace(s);
  if (ev.grade === 'good') return 'smirk';
  if (s.stop >= 1 && s.tally.combo % 5 === 4) return 'wink';
  return perfectFace(s.tally.combo);
}

function missedFace(s: FuryState) {
  if (s.pony.whiffs >= 3) return 'spiral';
  return s.stop >= 2 && s.pony.whiffs === 2 ? 'trumpet' : 'wail';
}

function perfectFace(run: number): PonyFace {
  if (run > 0 && run % 7 === 0) return 'bubble';
  if (run >= 5 && run % 3 === 2) return 'feral';
  return run % 2 === 0 ? 'cackle' : 'grin';
}

/**
 * Every buck is authored facing right. PonyView turns the whole rig to
 * put the hindquarters in the right lane. Only the drawing gets these tracks, so an
 * instant kick never turns into a teleport velocity on a death ragdoll.
 */
export class PonyAttacks {
  readonly command: PonyCommand;
  private readonly rig: Rig;
  private readonly tracks: Track[];
  private readonly body: Swing;
  private readonly special: Track;
  private readonly heels: Swing;
  private lastSide: Side = -1;
  private readonly head: number;
  private readonly buck: number;
  private readonly duck: number;
  private recoil = 0;
  private faceAt = -120;
  private face = -1;
  private showFace = false;
  private weight = 1;

  constructor(rig: Rig, moves: readonly Track[]) {
    this.rig = rig;
    this.command = new PonyCommand(rig);
    this.tracks = moves.slice();
    this.body = new Swing(this.tracks);
    this.special = playClip(this.tracks, this.tracks.length, null);
    this.heels = new Swing(this.tracks);
    this.head = slotAt(rig, 'head');
    this.buck = channelAt(rig, 'body', 'rotate');
    this.duck = channelAt(rig, 'head', 'rotate');
  }

  /** Start the correct leg on the tap's actual tick, even between draws. */
  kick(s: FuryState, ev: Kick) {
    // Both keys drive into one prop in demolition. Only a broken
    // panel should throw the weight off the front feet there.
    const prop = s.phase === 'demolition';
    const both =
      !prop &&
      (ev.side !== s.pony.aim ||
        (ev.side !== this.lastSide && s.step - this.heels.tick <= SPLIT_TICKS));
    this.lastSide = ev.side;
    const high = ev.type === 'kick' && ev.y >= AIR;
    const rapid = s.step - this.body.tick < 17;
    this.weight = rapid && !both ? 0.72 : 1;
    this.heels.start(both ? 'scissors' : legStrike(ev, high), s.step, false);
    this.body.start(
      weightShift(ev, high, both, prop ? 0 : s.tally.combo),
      s.step,
      !both,
    );
    if (s.step - this.faceAt < FACE_HOLD && !both) return;
    const face = expression(s, ev, both);
    this.face = attachmentAt(this.rig, 'face:' + face);
    this.faceAt = s.step;
  }

  /** A new hoof takes the whole weight shift while a POWER prop finishes independently. */
  update(s: FuryState) {
    this.command.read(s, this.heels.tick);
    const paid = s.meter.special;
    const move = paid?.footwork ? undefined : paid;
    const special = this.special;
    special.clip = move?.id ?? null;
    if (move) {
      const elapsed = s.step - move.startTick;
      special.time = elapsed * STEP;
      special.alpha = Math.min(1, (SPECIAL_TICKS[move.id] - elapsed) / 7);
    }
    const beat = s.step - winningDelay(s) / STEP;
    this.body.seek(beat, move ? 0 : this.weight);
    this.heels.seek(beat, 1);
    this.recoil =
      move?.id === 'dung' && this.heels.tick >= move.startTick
        ? craneRecoil(s.step - this.heels.tick) * special.alpha
        : 0;
    this.showFace = !paid && beat - this.body.tick < 39;
  }

  /** Only a regular Assquake lands in a seated pose. */
  get seated() {
    return this.special.clip === 'quake';
  }

  /** Write all tracks together, leaving flinch and swagger to the live layer. */
  sample(p: Pose) {
    sample(this.rig, this.tracks, 0, p);
    if (this.command.active) return this.command.sample(p);
    if (this.recoil) {
      p.local[this.buck] = (p.local[this.buck] ?? 0) + 0.19 * this.recoil;
      p.local[this.duck] = (p.local[this.duck] ?? 0) - 0.31 * this.recoil;
    }
    const face = this.showFace ? this.face : this.closingFace();
    if (face !== undefined) p.attachment[this.head] = face;
  }

  private closingFace() {
    // Below half weight the rig hands discrete slots back to the stance.
    // Keep the final expression through the fade so no idle face flashes
    // between the special and a kick already underway.
    const { clip, alpha } = this.special;
    if (clip === null || alpha >= 0.5) return undefined;
    const slots = this.rig.clips.get(clip)?.attachments;
    if (!slots) return undefined;
    for (const keys of slots)
      if (keys.slot === this.head) return keys.values.at(-1);
    return undefined;
  }
}

/** Throw the neck back on contact, then tuck the chin before the next tap. */
function craneRecoil(age: number) {
  if (age >= 20) return 0;
  if (age <= 4) return 0.36 + 0.16 * age;
  const t = (age - 4) / 16;
  return (1 - t) * Math.cos(1.36 * Math.PI * t);
}
