import { Container, type Graphics, Sprite, type Texture } from 'pixi.js';
import { ease } from '../../../../../packages/core/src/index';
import {
  attachmentAt,
  type Pose,
  POSE_STRIDE,
  type Rig,
  slotAt,
} from '../../../../../packages/rig/src/index';
import type { FuryEvent, FuryState, Side } from '../../sim/types/types';
import type { FuryArt } from '../art';
import { horseshoe } from '../riders/wakes';
import { CONTACT_TIME } from './strike';

const FLIGHT = 0.31;
const SPLAT = 0.21;
type Kick = Extract<FuryEvent, { type: 'kick' }>;
type Hurt = Extract<FuryEvent, { type: 'hurt' }>;

function biteAngle(guest: Hurt['actor']) {
  if (guest === 'stamp' || guest === 'plunger') return 1.47;
  if (guest === 'goose') return -0.65;
  return 0.22;
}

function fromChin(w: Float64Array, axis: number, x: number, y: number) {
  return (w[axis + 4] ?? 0) + x * (w[axis] ?? 0) + y * (w[axis + 2] ?? 0);
}

/** A second, much smaller version of the offending party hangs from her lip. */
export class SpitTake {
  private readonly art: FuryArt;
  private readonly head: Container;
  private readonly slot: number;
  private readonly purse: number;
  private readonly chin: number;
  private readonly layer: Container;
  private readonly mirror: boolean;
  private held?: Sprite;
  private slug?: Sprite;
  private shoe?: Graphics;
  private took = -1;
  private tilt = 0;
  private fired = -1;
  private side: Side = -1;
  private face: Side = 1;
  private target?: Container;
  private x = 0;
  private y = 0;

  constructor(rig: Rig, drawn: Container, art: FuryArt, layer: Container) {
    const head = drawn.getChildByLabel('head');
    if (!head) throw new RangeError('Missing pony head');
    this.head = head;
    this.slot = slotAt(rig, 'head');
    this.purse = attachmentAt(rig, 'face:purse');
    this.chin = (rig.slotBone[this.slot] ?? 0) * POSE_STRIDE;
    this.art = art;
    this.layer = layer;
    this.mirror = layer === drawn;
  }

  /** All three pieces are pooled on their respective layers. No recolouring or extra load. */
  clear() {
    if (this.held) this.held.visible = false;
    this.end();
  }

  private end() {
    if (this.shoe) this.shoe.visible = false;
    if (this.slug) this.slug.visible = false;
    this.fired = -1;
    this.target = undefined;
  }

  /** Only a wound can leave a souvenir. A helmet, guard or mercy bounce leaves nothing. */
  catch(s: FuryState, ev: Hurt, face?: Texture) {
    if (s.phase === 'dead') return;
    const fringe = this.head.getChildByLabel('fringe') ?? this.head;
    const part = (this.held ??= new Sprite({ anchor: 0.5, label: 'mouthful' }));
    fringe.addChild(part);
    part.texture = face ?? this.art.actor(ev.actor);
    part.visible = true;
    this.tilt = biteAngle(ev.actor);
    this.took = s.time;
    this.jaw(0);
  }

  /** A rubber suction cup flattens, shudders, then goes limp. @hot */
  private jaw(age: number) {
    const part = this.held;
    if (!part) return;
    const squash = 1 - ease.smoothstep(age / 0.08);
    const spring = Math.sin(age * 34) * (1 - ease.smoothstep(age / 0.32));
    const width = 40 / Math.max(part.texture.width, part.texture.height);
    // Pin the top of the catch to the lower lip so the stretched cell clears both eyes.
    const droop = 2 * squash + 3 * spring * (1 - squash);
    part.position.set(26 - 9 * squash, 18 + droop);
    part.rotation = this.tilt + 0.66 * spring;
    part.scale.set(width * (1 - 0.36 * squash), width * (1 + 0.28 * squash));
  }

  /** Empty taps during mercy can have a GOOD grade. Only a kick with a target spends the mouthful. */
  release(s: FuryState, ev: Kick, iron: boolean) {
    if (!iron && !this.held?.visible) return;
    this.end();
    this.fired = s.time;
    this.side = ev.side;
    this.face = s.pony.aim === 1 ? -1 : 1;
    this.x = ev.side * ev.d;
    this.y = -ev.y - 44;
    if (iron) {
      this.shoe ??= this.layer.addChild(horseshoe());
      this.shoe.label = 'flying horseshoe';
      this.shoe.visible = true;
    }
    if (this.held?.visible) {
      this.slug ??= this.layer.addChild(
        new Sprite({ anchor: 0.5, label: 'spitball' }),
      );
      this.slug.texture = this.held.texture;
      this.tilt = this.held.rotation;
      this.slug.visible = true;
      this.held.visible = false;
    }
  }

  /** The held blow keeps updating the same flank, even while the first victim changes shape. */
  follow(side: Side, x: number, y: number, at: number, target?: Container) {
    if (!this.slug?.visible || side !== this.side || at !== this.fired) return;
    this.target = target;
    this.x = x;
    this.y = y;
  }

  /** Leave the flinch, last heart and a special free to take precedence. @hot */
  pucker(p: Pose, time: number, last: number) {
    if (last === this.fired && this.fired >= 0 && time - this.fired < 0.133)
      p.attachment[this.slot] = this.purse;
  }

  /** The shot clears the lips at the actual facing, then keeps its course through the next turn. @hot */
  draw(p: Pose, time: number, facing: Side) {
    if (this.held?.visible && this.took >= 0) {
      const age = time - this.took;
      this.jaw(age);
      if (age >= 0.32) this.took = -1;
    }
    if (this.fired < 0) return;
    const age = time - this.fired;
    if (age >= FLIGHT) {
      this.end();
      return;
    }
    this.shoot(p.world, age, this.mirror ? facing : 1);
  }

  private shoot(w: Float64Array, age: number, flip: Side) {
    const h = this.chin;
    if (this.shoe?.visible)
      this.hurl(
        this.shoe,
        age,
        flip,
        this.face * fromChin(w, h, 31, 5),
        fromChin(w, h + 1, 31, 5),
      );
    const lip = this.held;
    if (this.slug?.visible && lip)
      this.smack(
        this.slug,
        age,
        flip,
        this.face * fromChin(w, h, lip.x, lip.y),
        fromChin(w, h + 1, lip.x, lip.y),
      );
  }

  /** The iron goes out the opposite end from the kick. Keep its last turn inside portrait. @hot */
  private hurl(shoe: Graphics, age: number, flip: Side, x: number, y: number) {
    const t = ease.linear(age / FLIGHT);
    const arc = t * (1 - t) * 4;
    const launch = ease.outQuad(t);
    const free = ease.smoothstep(age / CONTACT_TIME);
    x += (this.face * 78 - x) * free;
    y += (-96 - y) * free;
    const grow = 0.25 + 0.91 * ease.outCubic(t * 5);
    shoe.position.set(
      flip * (x + (this.face * 205 - x) * launch),
      y + (-95 - y) * launch - 97 * arc,
    );
    shoe.scale.set(flip * this.face * grow, grow);
    shoe.rotation = flip * this.face * (7.5 * t - 0.6);
    shoe.alpha = 1 - ease.smoothstep((t - 0.76) / 0.24);
  }

  /** Land before the foot lets go, then ride the original actor into its exit. @hot */
  private smack(slug: Sprite, age: number, flip: Side, x: number, y: number) {
    if (age >= SPLAT) {
      slug.visible = false;
      this.target = undefined;
      return;
    }
    const t = ease.linear(age / (CONTACT_TIME * 0.81));
    const press =
      ease.outQuad((t - 0.81) / 0.19) *
      (1 - ease.smoothstep((age - CONTACT_TIME) / 0.07));
    const size = 47 / Math.max(slug.texture.width, slug.texture.height);
    const victim = this.target;
    const live = victim && !victim.destroyed && victim.parent;
    const endX = live ? victim.x : this.x + this.side * 16;
    const endY = live ? victim.y - 11 : this.y - 12;
    slug.position.set(
      flip * (x + (endX - x) * t),
      y + (endY - y) * t - 365 * t * (1 - t),
    );
    slug.scale.set(
      flip * this.face * size * (1 + 0.31 * press),
      size * (1 - 0.55 * press),
    );
    const spin = this.tilt * (1 - t) + 5.52 * t + 5 * age;
    slug.rotation = flip * this.face * spin;
    slug.alpha = 1 - ease.smoothstep((age - 0.136) / (SPLAT - 0.136));
  }
}
