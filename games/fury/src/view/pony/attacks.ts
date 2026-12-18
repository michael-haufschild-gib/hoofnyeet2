import {
  attachmentAt,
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
import { STEP } from '../../sim/tuning';
import type { FuryEvent, FuryState } from '../../sim/types/types';

type Kick = Extract<FuryEvent, { type: 'kick' | 'super' }>;
type Strike = keyof typeof PONY_KICKS;

/** Taps within a 30 Hz frame take both pairs of hooves off the ground together. */
const SPLIT_TICKS = 4;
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
    if (tick !== this.tick) {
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
  const rear = ev.side === -1;
  if (high) return rear ? 'skyBuck' : 'skyPunch';
  const launch =
    ev.type === 'super' ||
    (ev.grade === 'perfect' && combo > 0 && combo % 3 === 0);
  if (launch) return rear ? 'flyingHoof' : 'flyingYeet';
  return rear ? 'buck' : 'uppercut';
}

function expression(s: FuryState, ev: Kick, both: boolean): PonyFace {
  if (both) return 'strain';
  if (ev.type === 'super') return 'feral';
  if (ev.grade === 'whiff') {
    if (s.pony.whiffs < 3) return 'wail';
    return s.tally.whiffs % 7 < 4 ? 'spiral' : 'strain';
  }
  if (ev.grade === 'good') return 'smirk';
  return perfectFace(s.tally.combo);
}

function perfectFace(run: number): PonyFace {
  if (run > 0 && run % 7 === 0) return 'bubble';
  if (run >= 5 && run % 3 === 2) return 'feral';
  return run % 2 === 0 ? 'cackle' : 'grin';
}

/**
 * Real taps use opposite ends of one profile. Stance and act tracks are
 * shared with PonyMoves. Only the drawing gets the impact tracks, so an
 * instant kick never turns into a teleport velocity on a death ragdoll.
 */
export class PonyAttacks {
  private readonly rig: Rig;
  private readonly tracks: Track[];
  private readonly body: Swing;
  private readonly special: Track;
  private readonly rear: Swing;
  private readonly front: Swing;
  private readonly head: number;
  private faceAt = -120;
  private face = -1;
  private showFace = false;
  private weight = 1;

  constructor(rig: Rig, moves: readonly Track[]) {
    this.rig = rig;
    this.tracks = moves.slice();
    this.body = new Swing(this.tracks);
    this.special = playClip(this.tracks, this.tracks.length, null);
    this.rear = new Swing(this.tracks);
    this.front = new Swing(this.tracks);
    this.head = slotAt(rig, 'head');
  }

  /** Start the correct leg on the tap's actual tick, even between draws. */
  kick(s: FuryState, ev: Kick) {
    const leg = ev.side === -1 ? this.rear : this.front;
    const opposite = ev.side === -1 ? this.front : this.rear;
    const both = s.step - opposite.tick <= SPLIT_TICKS;
    const high = ev.type === 'kick' && ev.y >= AIR;
    const rapid = s.step - this.body.tick < 17;
    this.weight = rapid && !both ? 0.72 : 1;
    leg.start(legStrike(ev, high), s.step, false);
    this.body.start(weightShift(ev, high, both, s.tally.combo), s.step, true);
    if (s.step - this.faceAt < FACE_HOLD && !both) return;
    const face = expression(s, ev, both);
    this.face = attachmentAt(this.rig, 'face:' + face);
    this.faceAt = s.step;
  }

  /** The special owns the centre, with both legs free to answer new taps. */
  update(s: FuryState) {
    const move = s.meter.special;
    const special = this.special;
    special.clip = move?.id ?? null;
    if (move) {
      const elapsed = s.step - move.startTick;
      special.time = elapsed * STEP;
      special.alpha = Math.min(1, (SPECIAL_TICKS[move.id] - elapsed) / 7);
    }
    this.body.seek(s.step, move ? 0 : this.weight);
    this.rear.seek(s.step, 1);
    this.front.seek(s.step, 1);
    this.showFace = !move && s.step - this.body.tick < 39;
  }

  /** Write all tracks together, leaving flinch and swagger to the live layer. */
  sample(p: Pose) {
    sample(this.rig, this.tracks, 0, p);
    if (this.showFace) p.attachment[this.head] = this.face;
  }
}
