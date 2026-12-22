import { Point, type Container } from 'pixi.js';
import { ease } from '../../../../../../packages/core/src/index';
import { PERCH } from '../../../sim/combat/blast';
import type { BossActor } from '../../../sim/content/bosses';
import type { BossBout } from '../../../sim/types/fight';
import type { Enemy, FuryState } from '../../../sim/types/types';
import { BOSS_PLANS } from '../plans';
import { stagePin } from '../first/cameo';
import { CheeseProps } from './wheel-art';

type Pass = Extract<BossBout, { kind: 'wheel' }>;
type Pin = { x: number; y: number };
const R = 68;

/** The axle and the tread read one projected distance, including space behind the loaded cart. @hot */
export function wheelShift(s: FuryState, e: Enemy, time: number, d: number) {
  if (e.bout?.kind !== 'wheel' || e.path.type === 'arc' || s.rampart || e.ammo)
    return 0;
  const arrive = ease.smoothstep((time - e.born - s.grid.beat * 3) / 0.2);
  return 44 * arrive * ease.smoothstep((d - 135) / (PERCH - 135));
}

/** @hot */
function stretch(part: Container, dx: number, dy: number, unit: number) {
  part.rotation = Math.atan2(dy, dx);
  part.scale.x = Math.sqrt(dx * dx + dy * dy) / unit;
}

/** @hot */
function pedal(p: CheeseProps, spin: number, brake: number) {
  const a = spin * 7;
  const x = Math.cos(a) * 10;
  const y = Math.sin(a) * 10;
  p.crank.rotation = a;
  p.mouse.y = 1 - Math.abs(y) * 0.28;
  p.mouse.rotation = (0.078 * x) / 10 - 0.32 * brake;
  p.far.position.set(-7, p.mouse.y + 4);
  p.near.position.copyFrom(p.far.position);
  stretch(p.near, 8 + x, 14 + y - p.near.y, 20);
  stretch(p.far, 8 - x, 14 - y - p.far.y, 20);
}

// The porters are stage business. No fighter or hit event joins the tread.
// Each foot keeps its point on the ground until the wheel rolls over it.
/** @hot */
function hitch(part: Container, x: number, mark: number, home: number) {
  const delta = x - mark;
  const angle = delta / R;
  const turn = Math.max(0, angle) + Math.min(0, angle) * home;
  const cling = delta < 0 ? home : 1;
  const roll = 1 - ease.smoothstep((Math.abs(delta) - 2) / 32);
  const leap = home * (1 - home);
  part.position.set(
    mark + (delta - R * Math.sin(turn)) * cling,
    (Math.cos(turn) - 1) * R - leap * 114,
  );
  part.rotation = turn - 0.4 * roll;
  part.scale.set(1 + 0.18 * roll, 1 - 0.6 * roll);
}

/** @hot */
function furrow(p: CheeseProps, x: number, travel: number, hold: boolean) {
  p.dirt.x = x;
  for (let i = 0; i < p.crumbs.length; i++) {
    const bit = p.crumbs[i];
    if (!bit) continue;
    const u = ((travel + i * 18) % 54) / 54;
    const spray = hold ? -1 : 1;
    bit.visible = travel > i * 13;
    bit.position.set(x - spray * (9 + 58 * u), -(105 + 36 * i) * u * (1 - u));
    bit.rotation = spray * u * 4;
    bit.scale.set(0.47 + 0.5 * (1 - u));
  }
}

/** @hot */
function opening(e: Enemy, b: Pass, time: number) {
  if (b.move === 'reset') return 1 - ease.smoothstep((time - b.changed) / 0.15);
  if (b.move === 'reverse')
    return 1 - ease.smoothstep((time - b.changed - 0.66) / 0.18);
  if (b.move !== 'roll') return 1;
  if (e.path.type !== 'lunge') return 0;
  return ease.smoothstep((time - e.at + e.path.span + 0.2) / 0.2);
}

/** A grounded wheel and its live cheese press. Local positive X points at Buttercup. */
export class CheeseRun {
  private readonly p: CheeseProps;
  private readonly rig: Container;
  private readonly grip: Container;
  private readonly joint = new Point();
  private readonly hand = new Point();

  constructor(root: Container, rig: Container, actor: BossActor) {
    this.rig = rig;
    if (actor === 'baler') throw new Error('The combine has its own rollers');
    const [name, x, y] = BOSS_PLANS[actor].feed;
    this.joint.set(x, y);
    this.grip = stagePin(rig, name);
    this.p = new CheeseProps(actor);
    root.addChild(this.p.stage);
  }

  /** Draw the chock into the same live joint that normally carries the round. @hot */
  private pull(open: number) {
    const { chock, cord, stage } = this.p;
    chock.visible = cord.visible = open < 1;
    if (!chock.visible) return;
    stage.toLocal(this.joint, this.grip, this.hand);
    const a = open * 1.3;
    const cos = Math.cos(a),
      sin = Math.sin(a);
    const x = 20 * cos + 46 * sin,
      y = 20 * sin - 46 * cos;
    chock.rotation = a;
    chock.position.set(
      -28 + (this.hand.x - x + 28) * open,
      (this.hand.y - y) * open - 130 * open * (1 - open),
    );
    cord.position.set(chock.x + x, chock.y + y);
    stretch(cord, this.hand.x - cord.x, this.hand.y - cord.y, 1);
  }

  /** @hot */
  private sandwich(face: number, pressure: number, brace: number) {
    const { rig, p } = this;
    const { top, base } = p;
    rig.x = face * (44 * pressure - 9 * brace);
    rig.rotation = face * (0.1 * brace - 0.06 * pressure);
    rig.scale.set(1 + 0.22 * pressure, 1 - 0.84 * pressure);
    top.visible = base.visible = pressure > 0;
    if (!top.visible) return;
    top.position.set(44, -41 - 125 * (1 - pressure));
    base.position.set(44, 0);
    top.scale.set(pressure);
    base.scale.set(pressure);
  }

  /** Sampled displacement owns both the rolling angle and the actual hoof target. @hot */
  pose(s: FuryState, e: Enemy, time: number, d: number, contact: Pin) {
    const bout = e.bout;
    if (bout?.kind !== 'wheel' || e.path.type === 'arc' || s.rampart || e.ammo)
      return this.finish(time, 0);
    const { p } = this;
    const side = -e.side;
    const travel = PERCH - d;
    const x = travel - R;
    p.stage.visible = true;
    p.stage.scale.x = side;
    p.hub.position.set(x, -R);
    const shift = wheelShift(s, e, time, d);
    p.rim.rotation = (travel + shift) / R;
    const open = opening(e, bout, time);
    const age = time - bout.changed;
    const reverse = bout.move === 'reverse';
    const back = reverse || bout.move === 'reset';
    const pressure = reverse
      ? ease.smoothstep((d - 157) / 77) *
        (1 - ease.smoothstep((age - 0.58) / 0.24))
      : 0;
    const strain =
      bout.hit < 0 ? 0 : 1 - ease.outQuad((time - bout.hit) / 0.15);
    this.sandwich(side, pressure, 4 * open * (1 - open) + strain);
    this.pull(open);
    pedal(p, p.rim.rotation, bout.move === 'stall' ? 1 : strain);
    furrow(p, x, travel + shift, back);
    const home = back ? open : 0;
    hitch(p.workers[0], x, 9 - shift, home);
    hitch(p.workers[1], x, 40 - shift, home);
    if (e.path.type === 'lunge' || e.shove) {
      contact.x = side * travel;
      contact.y = -R;
    }
  }

  /** A fatal finish belongs to the performer, even partway through a successful return. @hot */
  finish(_time: number, _age: number) {
    if (!this.p.stage.visible) return;
    this.p.stage.visible = false;
    this.sandwich(1, 0, 0);
  }
}
