import { ease } from '../../../../../packages/core/src/index';
import {
  attachmentAt,
  channelAt,
  type Pose,
  type Rig,
  slotAt,
} from '../../../../../packages/rig/src/index';
import { PONY_FACES, type PonyFace } from '../../rigs/pony';
import { rampage } from '../../sim/combat/slay';
import type { FuryEvent, FuryState, Side } from '../../sim/types/types';

type Prize = Extract<FuryEvent, { type: 'jackpot' | 'flip' }>;
type Bit = 'snog' | 'bowler' | 'change' | 'gum' | 'diva' | 'alarm';
type Expression = PonyFace | 'head' | 'offended-head';
/** Span in seconds, first impression, fraction at which second thoughts set in, and the reaction. */
const TAKES: Record<Bit, readonly [number, PonyFace, number, PonyFace]> = {
  snog: [0.84, 'smitten', 0.44, 'purse'],
  bowler: [1.04, 'wink', 0.23, 'smirk'],
  change: [0.38, 'wink', 1, 'wink'],
  gum: [0.95, 'purse', 0.66, 'aghast'],
  diva: [1.2, 'trumpet', 0.32, 'roar'],
  alarm: [0.57, 'aghast', 0.68, 'trumpet'],
};

function takeAt(s: FuryState, age: number): Bit | null {
  if (s.phase === 'boss' && age >= 0 && age < TAKES.alarm[0]) return 'alarm';
  if (s.phase !== 'clear') return null;
  if (s.stop >= 9 && s.stop % 3 === 0) return 'diva';
  if (s.stop >= 3 && s.stop % 3 === 1) return 'gum';
  if (s.stop >= 5 && s.stop % 3 === 2) return 'bowler';
  return null;
}

function nod(bit: Bit, t: number) {
  // The pop and vibrato end mid-oscillation. Let the victory pose take
  // the weight back as the last flecks of gum fade.
  const weight = ease.smoothstep((1 - t) / 0.16);
  switch (bit) {
    case 'diva':
      return -0.32 * Math.sin(t * Math.PI) + 0.07 * Math.sin(46 * t) * weight;
    case 'alarm':
      return -0.29 * Math.sin(t * Math.PI * 2);
    case 'snog':
      return 0.22 * Math.sin(t * Math.PI);
    case 'bowler':
      return -0.19 * Math.sin(t * Math.PI * 3);
    case 'change':
      return 0.12 * Math.sin(t * Math.PI * 2);
    case 'gum':
      return (
        -0.2 * Math.sin(t * Math.PI) + 0.35 * Math.sin(t * 3.9) * t * weight
      );
  }
}

/** Buttercup reacts to what she has actually pulled off, in the head bone's own axes. */
export class DoubleTake {
  private readonly offset: number;
  private readonly turn: number;
  private readonly slot: number;
  private readonly expressions: (Expression | undefined)[];
  private readonly faces = new Map<PonyFace, number>();
  private prize: Bit | null = null;
  private won = -1;
  private change = -1;
  private changed = 0;
  face: Expression = 'head';
  bit: Bit | null = null;
  progress = 0;
  elapsed = 0;

  constructor(rig: Rig) {
    this.turn = channelAt(rig, 'head', 'rotate');
    this.offset = channelAt(rig, 'head', 'x');
    this.slot = slotAt(rig, 'head');
    this.expressions = [];
    this.expressions[attachmentAt(rig, 'head')] = 'head';
    this.expressions[attachmentAt(rig, 'offended-head')] = 'offended-head';
    for (const name of PONY_FACES) {
      const index = attachmentAt(rig, 'face:' + name);
      this.expressions[index] = name;
      this.faces.set(name, index);
    }
  }

  /** An airborne payday is worth a wink. A clean sweep earns a disguise. */
  win(s: FuryState, ev: Prize) {
    if (ev.type === 'jackpot')
      this.prize = ev.prize === 'kiss' ? 'snog' : 'bowler';
    else {
      if (!ev.coins || s.time - this.won < 0.65) return;
      this.prize = 'change';
    }
    this.won = s.time;
  }

  /** Turn to watch the act, unless the player has already answered it. */
  watch(s: FuryState, time: number): Side {
    const rear = s.pony.aim === 1 ? -1 : 1;
    if (s.phase !== 'boss' || s.meter.special) return rear;
    const last = Math.max(s.pony.aimedAt, s.pony.lastKick.at);
    if (last >= s.since || time - last < 0.35) return rear;
    const beat = (time - s.since) / s.grid.beat;
    if (beat < 0.7 || beat >= 3.2) return rear;
    for (const e of s.enemies) if (e.kind === 'boss') return e.side;
    return rear;
  }

  private react(s: FuryState, time: number): Bit | null {
    const age =
      time - s.since - (s.phase === 'boss' ? s.grid.beat * 0.91 : 0.07);
    let bit = takeAt(s, age);
    let t = age;
    if (this.prize && time - this.won < TAKES[this.prize][0]) {
      bit = this.prize;
      t = time - this.won;
    }
    if (!bit || t < 0 || t >= TAKES[bit][0]) return null;
    this.progress = t / TAKES[bit][0];
    return bit;
  }

  private lean(p: Pose, bit: Bit, index: number) {
    const t = this.progress;
    const [, first, turn, last] = TAKES[bit];
    p.local[this.turn] = (p.local[this.turn] ?? 0) + nod(bit, t);
    const reach = bit === 'snog' ? 7 : -4;
    p.local[this.offset] =
      (p.local[this.offset] ?? 0) + reach * Math.sin(t * Math.PI);
    return this.faces.get(t < turn ? first : last) ?? index;
  }

  /** A flinch, the last heart, and a special's own facial acting always win. */
  stage(s: FuryState, p: Pose, time: number) {
    let index = p.attachment[this.slot] ?? -1;
    const original = this.expressions[index] ?? 'head';
    this.bit = this.canAct(s, original, time) ? this.react(s, time) : null;
    if (this.bit) {
      index = this.lean(p, this.bit, index);
      p.attachment[this.slot] = index;
    }
    if (index !== this.change) {
      this.change = index;
      this.changed = time;
      this.face = this.expressions[index] ?? 'head';
    }
    this.elapsed = Math.max(0, time - this.changed);
    const pop = 1 - ease.smoothstep(this.elapsed / 0.135);
    p.local[this.turn] =
      (p.local[this.turn] ?? 0) + pop * 0.08 * Math.sin(43 * this.elapsed);
  }

  private canAct(s: FuryState, original: Expression, time: number) {
    if (s.meter.special || original === 'singed' || original === 'spring')
      return false;
    if (original === 'spiral') return false;
    return (
      !rampage(s) || (this.prize === 'snog' && time - this.won < TAKES.snog[0])
    );
  }
}
