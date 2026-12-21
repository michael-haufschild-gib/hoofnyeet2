import type { Container } from 'pixi.js';
import { ease } from '../../../../../../packages/core/src/index';
import { STEP } from '../../../sim/tuning';
import type { FuryArt } from '../../art';
import { pictureOf } from '../../gear/acts';
import type { FinaleFrame } from '../end/stage';

/** Dinner props are centred in individual square cells, with hinges measured in painting pixels. */
export function dinnerCel(
  art: FuryArt,
  parent: Container,
  cell: number,
  tall: number,
  label: string,
) {
  const part = parent.addChild(pictureOf(art.stuntProp('LRXLL', cell), tall));
  part.label = label;
  return part;
}

/** Keep the recovery on the previous contact until the new wind-up begins. @hot */
export function kitchenBeat(f: FinaleFrame) {
  if (f.age < f.second - 0.225) return f.first;
  if (f.age < f.third - 0.225) return f.second;
  return f.age < f.last - 0.225 ? f.third : f.last;
}

/** The spit has four strikes. For the other acts the third strike is the last. @hot */
export function kitchenIndex(f: FinaleFrame, at: number) {
  if (at === f.first) return 0;
  if (at === f.second) return 1;
  return at === f.third ? 2 : 3;
}

/** Let a slow display see the tool fully extended before the joint recoils. @hot */
export function dinnerThrust(t: number) {
  return (
    ease.smoothstep((t + 0.204) / 0.196) *
    (1 - ease.smoothstep((t - 0.018) / 0.187))
  );
}

/** The cast's seat numbers persist across strikes. Match the individual place on this serving instead. @hot */
export function servingRank(f: FinaleFrame, at: number, x: number, y: number) {
  const strike = kitchenIndex(f, at);
  for (let rank = 0; rank < 3; rank++) {
    const point = f.aim(strike, rank);
    if (point?.x === x && point.y === y) return rank;
  }
  return 0;
}

/** Wind the spare tip toward the next place behind the visible leader. Only recorded guests can ride it. */
export class DinnerAim {
  x = 0;
  y = 0;

  /** @hot */
  lineUp(f: FinaleFrame, index: number, rank: number, x: number, y = f.floor) {
    const point = f.aim(index, rank);
    this.x = point?.x ?? x;
    this.y = point?.y ?? y;
    if (point || !rank) return !!point;
    const beat = f.score.strikes[index];
    if (!beat?.side || beat.count === 'all' || rank >= beat.count) return false;
    const lead = f.aim(index);
    if (!lead) return false;
    const gap = Math.min(59, Math.max(31, lead.tall * 0.52));
    this.x = lead.x + (f.age < beat.tick * STEP ? beat.side * rank * gap : 0);
    this.y = lead.y;
    return true;
  }
}

/** A skewer or tongue stretches from a moving socket. Its victim rides the same tip on the way back. */
export class DinnerReach {
  private readonly part;
  private readonly long;
  x = 0;
  y = 0;

  constructor(part: Container, long: number) {
    this.part = part;
    this.long = long;
  }

  /** @hot */
  extend(
    x: number,
    y: number,
    targetX: number,
    targetY: number,
    reach: number,
    arc: number,
  ) {
    const part = this.part;
    const swing = 4 * reach * (1 - reach);
    const dx = (targetX - x) * reach + arc * swing;
    const dy = (targetY - y) * reach - 13 * swing;
    this.x = x + dx;
    this.y = y + dy;
    const length = Math.hypot(dx, dy);
    part.visible = length > 0;
    part.position.set(x, y);
    part.rotation = Math.atan2(dy, dx);
    part.scale.set(length / this.long, Math.min(1, length / 48));
  }
}
