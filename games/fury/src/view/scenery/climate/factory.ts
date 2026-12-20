import { Container } from 'pixi.js';
import { ease } from '../../../../../../packages/core/src/index';
import { CLIMATE } from '../../../content/climate';
import { KNOCKOUT_CUES } from '../../../content/finish';
import type { Enemy, FuryState, Side } from '../../../sim/types/types';
import type { FuryArt } from '../../art';
import { ventImpulse } from '../vents/marks';
import { Chimney } from './boiler';
import { Polluter } from './polluter';
import { Windfall } from './windfall';

function principal(e: Enemy) {
  return e.kind === 'boss' && e.actor === CLIMATE.actor;
}

function pressure(e: Enemy, time: number) {
  if (e.path.type === 'lunge') {
    const left = e.at - e.path.span - time;
    return (
      e.side *
      ease.smoothstep((0.22 - left) / 0.22) *
      ease.smoothstep((left + 0.17) / 0.17)
    );
  }
  if (e.count > 0 && e.ammo === 0) return 0;
  const until = e.next - time;
  return (
    e.side * ease.smoothstep(1 - until / 0.35) * ease.smoothstep(until / 0.08)
  );
}

/** One pair of foreground chimneys stays within the crop, even when the painting repeats. */
export class ClimateWorks {
  readonly view = new Container({ label: 'smog works' });
  readonly left;
  readonly right;
  private readonly mill;
  private centre = 0;
  private clock = 0;
  private erupted: number | null = null;
  private load = 0;
  private hp = 0;

  constructor(art: FuryArt) {
    this.left = new Chimney(art, -1);
    this.right = new Chimney(art, 1);
    this.mill = new Windfall(art);
    this.view.addChild(this.left.view, this.right.view, this.mill.view);
  }

  /** Keep both rims inside a narrow phone and all machinery above the stands. */
  fit(width: number, ground: number, lane: number) {
    const scale = Math.min(width / 580, lane / 315, (ground - lane) / 155);
    const wing = Math.min(339, (width * 0.353) / scale);
    this.centre = width / 2;
    this.view.position.set(this.centre, lane - 27 * scale);
    this.view.scale.set(scale);
    this.left.view.x = -wing;
    this.right.view.x = wing;
  }

  /** The planet lands on the same tick on both sides of the sheet. @hot */
  punch(age: number) {
    const slit =
      ease.smoothstep((age - 0.023) / 0.112) *
      ease.smoothstep((0.93 - age) / 0.19);
    const t = age - KNOCKOUT_CUES.breakup;
    const crush = ventImpulse(t, -0.066, 0, 0.096);
    const rebound = ventImpulse(t, 0, 0.096, 0.203);
    const rise = 35 - 31 * crush + 11 * rebound;
    this.left.punch(slit, rise, crush);
    this.right.punch(slit, rise, crush);
  }

  /** Both legs have independent switches. @hot */
  kick(seconds: number, side: Side) {
    if (this.erupted !== null) return;
    const stack = side < 0 ? this.left : this.right;
    stack.kick(seconds);
  }

  /** Existing throws, lunges and damage drive the pressure, including super and return damage. */
  rivals(s: FuryState, find: (uid: number) => Container | null) {
    this.load = 0;
    if (s.phase !== 'boss' || this.erupted !== null) return;
    const e = s.enemies.find(principal);
    if (!e) return;
    if (e.hp < this.hp) this.kick(this.clock, e.side);
    this.hp = e.hp;
    this.load = pressure(e, s.time);
    if (e.count !== 0) return;
    const body = find(e.uid)?.getChildByLabel('climate change');
    if (body instanceof Polluter) body.emerge(this);
  }

  /** Hand off from the live boss to the one-shot mill in the same clock as the painting. */
  erupt() {
    this.erupted ??= this.clock;
  }

  /** Independent pistons use scene time, so pauses hold and a new attempt starts from rest. @hot */
  frame(shift: number, seconds: number, fade: number, tier: number) {
    this.clock = seconds;
    const time = seconds - fade;
    this.view.visible = time >= 0;
    if (!this.view.visible) return;
    this.view.x = this.centre + shift;
    this.view.alpha = fade > 0 ? ease.smoothstep(time / 0.26) : 1;
    const age = this.erupted === null ? -1 : seconds - this.erupted;
    this.left.frame(seconds, this.load, age, tier);
    this.right.frame(seconds, this.load, age, tier);
    this.mill.frame(age, this.right.view.x, tier);
  }
}
