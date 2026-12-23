import { Container, Sprite } from 'pixi.js';
import { ease } from '../../../../../packages/core/src/index';
import {
  attachmentAt,
  channelAt,
  type Pose,
  type Rig,
  slotAt,
} from '../../../../../packages/rig/src/index';
import { rampage } from '../../sim/combat/slay';
import type { FuryEvent, FuryState, Side } from '../../sim/types/types';
import type { FuryArt } from '../art';
import { stuntProp } from '../gear/acts';
import { SpitTake } from './spit';
import type { StrikingHoof } from './strike';

type Swing = Extract<FuryEvent, { type: 'kick' | 'super' }>;
const THRUST = 0.1;
const EXIT = 0.25;

/** The same flared nozzle and beans the can on her saddle fires. */
class Thruster {
  private readonly pipe: Sprite;
  private readonly flame: Sprite;
  private readonly side: Side;

  constructor(art: FuryArt, layer: Container, side: Side) {
    this.side = side;
    this.pipe = stuntProp(art, 'sidecar', layer, 1, 35, 'afterburner');
    this.pipe.scale.x *= -side;
    this.flame = stuntProp(art, 'sidecar', layer, 2, 38, 'backblast');
    this.flame.anchor.x = 0.98;
  }

  /** Each plume starts at the lip of its own nozzle. @hot */
  fire(burn: number) {
    const side = this.side;
    const x = 28 - burn * 6;
    const angle = 0.28 + 0.04 * burn;
    this.pipe.position.set(side * x, 7);
    this.pipe.rotation = this.flame.rotation = side * angle;
    this.flame.position.set(
      side * (x + 13 * Math.cos(angle)),
      7 + 13 * Math.sin(angle),
    );
    this.flame.setSize(64 * burn, 48 * burn);
    this.flame.scale.x = -side * Math.abs(this.flame.scale.x);
  }
}

/** The two foreshortened haunches wear the actual torso skin, including its dapples. */
class Rump {
  private readonly view = new Container({ label: 'about-face' });
  private readonly left = new Sprite({ anchor: 0.5, label: 'haunch' });
  private readonly right = new Sprite({ anchor: 0.5, label: 'haunch' });
  private readonly rockets = new Container({ label: 'bean jets' });
  private readonly torso: Container;
  private readonly art: FuryArt;
  private near?: Thruster;
  private far?: Thruster;
  private body?: Sprite;

  constructor(torso: Container, art: FuryArt) {
    this.art = art;
    this.torso = torso;
    this.view.addChild(this.right, this.rockets);
  }

  turn(beans: boolean) {
    this.rockets.visible = beans;
    if (beans) {
      this.near ??= new Thruster(this.art, this.rockets, -1);
      this.far ??= new Thruster(this.art, this.rockets, 1);
    }
  }

  rest() {
    if (!this.view.visible) return;
    if (this.body && !this.body.destroyed) this.body.renderable = true;
    this.left.visible = this.view.visible = false;
  }

  private fit() {
    if (this.body && !this.body.destroyed) return this.body;
    const body = this.torso.getChildByLabel('torso');
    if (!(body instanceof Sprite)) throw new RangeError('Missing pony coat');
    this.body = body;
    this.left.texture = this.right.texture = body.texture;
    // A fresh torso replaces the old sprite. Detach the flank before counting layers above the new one.
    this.left.removeFromParent();
    this.torso.addChildAt(this.left, this.torso.getChildIndex(body) + 1);
    this.torso.addChild(this.view);
    return body;
  }

  /** The near cheek strikes first, the other takes the load a fraction later. @hot */
  thrust(turn: number, sway: number, drop: number) {
    const body = this.fit();
    body.renderable = turn === 0;
    this.left.visible = this.view.visible = turn > 0;
    const spread = 22 * turn + 3 * drop;
    this.view.position.set(-16 * turn + 6 * sway, 3 * turn + drop * 3);
    this.view.rotation = 0.11 * sway;
    this.left.setSize(108 - 44 * turn + 12 * drop, 75 + 6 * turn - 15 * drop);
    this.left.position.set(this.view.x - spread, this.view.y + 2 * sway);
    this.left.rotation = this.view.rotation;
    const width = (64 + 10 * drop) * ease.outQuad(turn);
    this.right.setSize(width, 28 + 53 * turn - 12 * drop);
    this.right.scale.x = -Math.abs(this.right.scale.x);
    this.right.position.set(44 + 10 * turn + 8 * drop - width / 2, -4 * sway);
    if (this.rockets.visible) {
      this.rockets.scale.set(ease.outCubic((turn - 0.38) / 0.62));
      this.near?.fire(drop);
      this.far?.fire(drop);
    }
  }
}

/** The third empty buck twists the saddle toward us. A real landing always has first use of the hoof. */
export class Backfire {
  readonly spit: SpitTake;
  /** The angle of the flank, from side-on to facing the camera. */
  swivelAmount = 0;
  private readonly art: FuryArt;
  private readonly torso: Container;
  private readonly tip: number;
  private readonly rise: number;
  private readonly neck: number;
  private readonly look: number;
  private readonly order: number[];
  private readonly chin: number;
  private readonly tail: number;
  private readonly root: number;
  private readonly knee: number;
  private readonly hoof: number;
  private readonly far: number;
  private readonly hip: number;
  private readonly bent: number;
  private readonly straight: number;
  private rump?: Rump;
  private at: number | 'braced' | null = null;
  private wave = 0;
  private bend = 0;
  private forward = false;

  constructor(rig: Rig, drawn: Container, art: FuryArt, layer: Container) {
    const body = drawn.getChildByLabel('torso');
    if (!body) throw new RangeError('Missing pony torso');
    this.torso = body;
    this.art = art;
    this.spit = new SpitTake(rig, drawn, art, layer);
    this.tip = channelAt(rig, 'body', 'rotate');
    this.rise = channelAt(rig, 'body', 'y');
    this.neck = channelAt(rig, 'head', 'rotate');
    this.look = channelAt(rig, 'head', 'x');
    this.chin = channelAt(rig, 'head', 'y');
    this.tail = channelAt(rig, 'tail', 'rotate');
    this.root = channelAt(rig, 'tail', 'x');
    this.order = [
      'backLeg1',
      'frontLeg1',
      'backLeg2',
      'frontLeg2',
      'torso',
      'tail',
      'head',
    ].map((name) => slotAt(rig, name));
    this.knee = channelAt(rig, 'backLeg2', 'rotate');
    this.hoof = slotAt(rig, 'backLeg2');
    this.far = channelAt(rig, 'backLeg1', 'x');
    this.hip = channelAt(rig, 'backLeg2', 'x');
    this.bent = attachmentAt(rig, 'bentLeg');
    this.straight = attachmentAt(rig, 'straightLeg');
  }

  /** The sim saturates at three. A barrage into thin air earns one spin, until a kick connects. */
  kick(s: FuryState, ev: Swing) {
    if (ev.type !== 'kick') return false;
    if (ev.grade !== 'whiff') {
      if (ev.d > 0) {
        this.spit.release(s, ev, this.at !== null);
        this.at = null;
        this.rest();
      }
      return false;
    }
    if (this.at !== null || s.pony.whiffs < 3 || s.meter.special || rampage(s))
      return false;
    this.at = s.time;
    this.rump ??= new Rump(this.torso, this.art);
    this.rump.turn(s.mods.beans);
    return true;
  }

  /** A tin parry plants a heel but leaves the spare shoe for the next scoring kick. */
  plant(at: number) {
    if (typeof this.at !== 'number' || this.at > at) return;
    this.at = 'braced';
    this.rest();
  }

  /** The trip to the next arena and a death cut the act short. */
  clear() {
    this.at = null;
    this.rest();
    this.spit.clear();
  }

  private rest() {
    this.forward = false;
    this.swivelAmount = 0;
    this.rump?.rest();
  }

  /** Throw the tail up out of the way and seat its root over the new centre seam. @hot */
  private swivel(p: Pose, age: number, turn: number, drop: number) {
    const m = p.local;
    const sway = turn * Math.sin((age - 0.075) * 39);
    const load = turn - 1.8 * drop;
    m[this.tip] = (m[this.tip] ?? 0) * (1 - 0.88 * turn) + 0.13 * sway;
    m[this.rise] = (m[this.rise] ?? 0) - 14 * load;
    m[this.neck] = (m[this.neck] ?? 0) - 0.38 * load;
    m[this.chin] = (m[this.chin] ?? 0) - 26 * turn;
    m[this.look] = (m[this.look] ?? 0) - 17 * turn;
    const hip = m[this.hip] ?? -40;
    m[this.hip] = hip + (-61 + 6 * sway - hip) * turn;
    m[this.far] = (m[this.far] ?? 0) + 34 * turn;
    m[this.root] = (m[this.root] ?? 0) + 31 * turn + 6 * sway;
    m[this.root + 1] = (m[this.root + 1] ?? 0) - 10 * turn;
    const tail = m[this.tail] ?? 0;
    m[this.tail] = tail + turn * (1.22 + 0.82 * drop - 0.4 * sway - tail);
    this.swivelAmount = turn;
    this.showBack(p, turn > 0.42);
    this.rump?.thrust(turn, sway, drop);
  }

  private showBack(p: Pose, forward: boolean) {
    if (forward) {
      p.order.set(this.order);
      p.orderChanged = !this.forward;
    }
    this.forward = forward;
  }

  /** The next tap gets its full first pose, including during the follow-through. @hot */
  pose(s: FuryState, p: Pose, time: number) {
    this.wave = 0;
    if (!s.meter.special) this.spit.pucker(p, time, s.pony.lastKick.at);
    if (typeof this.at !== 'number') return;
    if (
      s.meter.special ||
      s.meter.detonationTick !== undefined ||
      s.phase === 'travel'
    ) {
      this.rest();
      return;
    }
    const age = time - this.at;
    const since = time - s.pony.lastKick.at;
    if (age < EXIT) this.twist(p, age, since);
    else this.rest();
    if (since > 0.18) this.crook(p, ease.smoothstep((since - 0.18) / 0.07));
  }

  private twist(p: Pose, age: number, since: number) {
    const turn =
      ease.smoothstep(age / 0.059) *
      (1 - ease.smoothstep((age - 0.155) / 0.095));
    const drop =
      ease.smoothstep((age - 0.064) / (THRUST - 0.064)) *
      (1 - ease.smoothstep((age - THRUST) / 0.067));
    this.swivel(p, age, turn, drop);
    const give = since >= age ? 1 : ease.smoothstep((since - 0.034) / 0.055);
    this.flick(p, age, turn * give, drop);
  }

  private crook(p: Pose, weight: number) {
    const angle = p.local[this.knee] ?? 0;
    p.local[this.knee] = angle + (Math.PI * 0.78 - angle) * weight;
    if (this.wave <= 0.1 && weight > 0.5) p.attachment[this.hoof] = this.bent;
  }

  private flick(p: Pose, age: number, turn: number, drop: number) {
    const angle = p.local[this.knee] ?? 0;
    const curl = Math.sin((age - 0.04) * 38);
    const aim = Math.PI + 0.39 * curl + 0.28 * drop;
    p.local[this.knee] = angle + (aim - angle) * turn;
    this.wave = turn * (39 + 25 * drop);
    this.bend = turn * 19 * Math.sin(48 * (age - 0.075));
    if (this.wave > 0.1) p.attachment[this.hoof] = this.straight;
  }

  /** The shin ripples, the shod ankle remains rigid. @hot */
  whip(p: Pose, leg: StrikingHoof) {
    if (this.wave > 0.1) leg.whip(p, this.wave, this.bend);
  }
}
