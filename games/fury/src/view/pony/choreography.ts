import { ease } from '../../../../../packages/core/src/index';
import {
  attachmentAt,
  channelAt,
  type Pose,
  type Rig,
  slotAt,
} from '../../../../../packages/rig/src/index';
import { PONY_BENT_LENGTH, PONY_FACES, type PonyFace } from '../../rigs/pony';
import { GUARD_TICKS } from '../../sim/combat/special';
import { STEP } from '../../sim/tuning';
import { commandShow } from '../../sim/types/command';
import type { FootCode, FootMark } from '../../sim/types/footwork';
import type { FuryState, Side } from '../../sim/types/types';
import { PONY_ROUTINES } from './routines';
import { PONY_STANCES } from './stances';

type Stance = keyof typeof PONY_STANCES;
type Shape = (typeof PONY_STANCES)[Stance];
type Frame = { at: number; pose: Stance; face: Stance };
type Score = { frames: Frame[]; first: number; last: number };
const SCORES: Partial<Record<FootCode, Score>> = {};
const RETURN = 45;
const DELAY = [0, 0, 0, 0.13, 0, 0.32];

function holdFace(from: number, hit: number, face: Stance, punch: Stance) {
  return from > 0 && hit - from < 20 ? face : punch;
}

function gather(
  frames: Frame[],
  from: number,
  ready: number,
  business: Stance[],
) {
  const step = (ready - from) / (business.length + 1);
  let at = from;
  for (const pose of business) {
    at += step;
    frames.push({ at, pose, face: pose });
  }
}

function score(code: FootCode): Score {
  const [opening, exit, ...accents] = PONY_ROUTINES[code];
  const { strikes, ticks } = commandShow(code);
  const first = strikes[0]?.tick ?? 0;
  const frames: Frame[] = [];
  let from = 0;
  if (first > 0) frames.push({ at: 0, pose: opening, face: opening });
  for (let i = 0; i < strikes.length; i++) {
    const strike = strikes[i],
      accent = accents[i];
    if (!strike || !accent)
      throw new RangeError('Missing Buttercup pose for ' + code);
    const [load, punch, ...business] = accent;
    const hit = strike.tick;
    const ready = hit - Math.min(11, Math.round((hit - from) * 0.43));
    gather(frames, from, ready, business);
    // Hold a readable expression between rapid shots, even as the legs keep loading.
    const face = frames.at(-1)?.face ?? opening;
    if (ready > from) frames.push({ at: ready, pose: load, face });
    const strikeFace = holdFace(from, hit, face, punch);
    frames.push(
      { at: hit, pose: punch, face: strikeFace },
      { at: hit + 3, pose: punch, face: strikeFace },
    );
    from = hit + 3;
  }
  frames.push({ at: ticks + 20, pose: exit, face: exit });
  return { frames, first, last: ticks - 1 };
}

function holder(s: FuryState) {
  if (s.phase === 'dead' || s.phase === 'travel') return;
  if (s.meter.special) return s.meter.special.footwork;
  if (s.phase === 'clear') return;
  const { guard } = s.meter;
  if (!guard?.footwork) return;
  const guardAt = guard.untilTick - GUARD_TICKS;
  if (s.step - guardAt >= RETURN || s.pony.lastKick.at >= guardAt * STEP)
    return;
  return guard.footwork;
}

function cueTick(s: FuryState, mark: FootMark) {
  const { special, guard } = s.meter;
  if (special) return special.startTick;
  return (guard?.untilTick ?? 0) - GUARD_TICKS - commandShow(mark.code).ticks;
}

function gripAt(code: FootCode, tick: number) {
  switch (code) {
    case 'LLXRR.RX':
      return (
        ease.smoothstep((tick - 77) / 22) *
        (1 - ease.smoothstep((tick - 196) / 15))
      );
    case 'LLXRR.LL':
      return (
        ease.smoothstep((tick - 29) / 12) *
        (1 - ease.smoothstep((tick - 188) / 10))
      );
    case 'LLRRX.LLR':
      return (
        ease.smoothstep(tick / 19) * (1 - ease.smoothstep((tick - 125) / 14))
      );
    default:
      return 0;
  }
}

function joint(p: Pose, at: number, target: number, amount: number) {
  const before = p.local[at] ?? 0;
  p.local[at] = before + (target - before) * amount;
}

function axes(rig: Rig) {
  return [
    channelAt(rig, 'body', 'x'),
    channelAt(rig, 'body', 'y'),
    channelAt(rig, 'body', 'rotate'),
    channelAt(rig, 'head', 'rotate'),
    channelAt(rig, 'head', 'y'),
    channelAt(rig, 'tail', 'rotate'),
    channelAt(rig, 'frontLeg1', 'rotate'),
    channelAt(rig, 'frontLeg2', 'rotate'),
    channelAt(rig, 'backLeg1', 'rotate'),
    channelAt(rig, 'backLeg2', 'rotate'),
  ] as const;
}

/** Buttercup plays the arena's score from its tick or the rehearsal's from its supplied age. */
export class PonyCommand {
  private readonly rig: Rig;
  private readonly axes: ReturnType<typeof axes>;
  private readonly head: number;
  private readonly hand: number;
  private readonly folded: number;
  private readonly faces = new Map<PonyFace, number>();
  private readonly scale: number;
  private readonly length: number;
  private readonly hind: number;
  private readonly straight: number;
  private drill: FootMark | null = null;
  private mark: FootMark | null = null;
  private tick = 0;
  private free = 1;

  constructor(rig: Rig) {
    this.rig = rig;
    this.axes = axes(rig);
    this.head = slotAt(rig, 'head');
    this.hand = slotAt(rig, 'frontLeg2');
    this.folded = attachmentAt(rig, 'bentLeg');
    this.scale = channelAt(rig, 'body', 'scaleX');
    this.hind = slotAt(rig, 'backLeg2');
    this.straight = attachmentAt(rig, 'straightLeg');
    this.length = rig.length[rig.slotBone[this.hind] ?? 0] ?? 0;
    for (const face of PONY_FACES)
      this.faces.set(face, attachmentAt(rig, 'face:' + face));
  }

  perform(mark: FootMark | null, age: number) {
    this.drill = mark;
    this.tick = Math.max(0, Math.floor(age / STEP + 1e-7));
  }

  /** A real tap always takes the turn. Drill inputs remain parked on their last bag. */
  lead(s: FuryState, press: Side | null): Side | null {
    if (this.drill) return this.drill.side;
    if (press !== null) return press;
    const mark = holder(s);
    if (!mark || s.pony.aimedAt >= cueTick(s, mark) * STEP) return null;
    return mark.side;
  }

  read(s: FuryState, kickedAt: number) {
    this.mark = this.drill;
    if (this.drill) {
      this.free = 1;
      return;
    }
    const mark = holder(s);
    if (!mark) return;
    this.mark = mark;
    this.tick = s.step - cueTick(s, mark);
    this.free = ease.smoothstep((s.step - kickedAt - 16) / 14);
  }

  get active() {
    return this.mark !== null;
  }

  /** The after-beat returns gradually to the current stance, even across a skipped draw. */
  sample(p: Pose) {
    if (!this.mark) return;
    const code = this.mark.code;
    const { frames, first, last } = (SCORES[code] ??= score(code));
    const tick = this.tick;
    const out = ease.smoothstep((last + RETURN - tick) / 22);
    const weight =
      out * (first > 0 ? 0.33 + 0.67 * ease.smoothstep(tick / 9) : 1);
    let from = frames[0];
    if (!from) return;
    let next: Frame = from;
    for (const f of frames) {
      next = f;
      if (f.at > tick) break;
      from = f;
    }
    const t = (tick - from.at) / Math.max(1, next.at - from.at);
    this.bend(p, PONY_STANCES[from.pose], PONY_STANCES[next.pose], t, weight);
    if (out > 0.21)
      p.attachment[this.head] =
        this.faces.get(PONY_STANCES[from.face].face) ?? -1;
  }

  private bend(p: Pose, a: Shape, b: Shape, t: number, weight: number) {
    let i = 0;
    for (const at of this.axes) {
      const delay = DELAY[i] ?? 0;
      const k = ease.smoothstep((t - delay) / (1 - delay));
      const offset = (1 - k) * (a.channels[i] ?? 0) + k * (b.channels[i] ?? 0);
      // Keep the expression and tail. The player owns the hips, shoulder and all four legs.
      const open = i >= 3 && i <= 5 ? 1 : this.free;
      joint(p, at, (this.rig.setup[at] ?? 0) + offset, weight * open);
      i++;
    }
  }

  /** Raise the shoulder until a bent foreleg reaches the clasp at the prop's real stage registration. */
  grip(p: Pose, face: Side) {
    if (!this.mark || this.mark.side === face) return;
    const amount = gripAt(this.mark.code, this.tick) * this.free;
    if (amount <= 0) return;
    const [shift, up, tip, , , , , arm] = this.axes;
    const angle = Math.max(
      -0.72,
      Math.min(-0.62, -0.65 + (p.local[tip] ?? 0) * 0.09),
    );
    const c = Math.cos(angle),
      s = Math.sin(angle);
    const scale = p.local[this.scale] ?? 1;
    const dx = (34 - (p.local[shift] ?? 0)) / scale - 36 * c + 5 * s;
    const span = Math.hypot(PONY_BENT_LENGTH, 2.5);
    const shoulder = -47 - Math.sqrt(span * span - dx * dx) * scale;
    const roll = Math.atan2(2.5, PONY_BENT_LENGTH) + Math.acos(dx / span);
    joint(p, tip, angle, amount);
    joint(p, up, shoulder - (36 * s + 5 * c) * scale, amount);
    joint(p, arm, roll - angle, amount);
    if (amount > 0.5) p.attachment[this.hand] = this.folded;
    this.plant(p, shoulder / scale, angle, amount);
  }

  /** Keep a loaded heel planted under the rope. A live strike always gets its painted arc back. */
  private plant(p: Pose, shoulder: number, angle: number, amount: number) {
    if (amount <= 0) return;
    const far = this.axes[8],
      near = this.axes[9];
    const sin = Math.sin(angle);
    const straight = Math.PI / 2 - angle;
    const brace = Math.acos(Math.min(1, (76 * sin - shoulder) / this.length));
    joint(p, near, straight + brace, amount);
    if (amount > 0.5) p.attachment[this.hind] = this.straight;
    const turn = (p.local[far] ?? 0) - straight;
    const clear = Math.acos(Math.min(1, (67 * sin - shoulder) / this.length));
    if (Math.abs(turn) < clear) joint(p, far, straight - clear, amount);
  }
}
