import { Container, Graphics, Point, Sprite } from 'pixi.js';
import { ease } from '../../../../../../packages/core/src/index';
import type { FuryArt } from '../../art';
import type { SlingPose } from './blocking';

const CELL = 288;
const MUZZLE = new Point(205, 0);
const EJECT = new Point(49, -29);
const BUCKLE = new Point(33, 11);
const TRIGGER = new Point(10, 26);
const GUARD = new Point(141, 42);
const NAPE = new Point(-24, -46);
const NEAR = new Point(-57, -69);
const FAR = new Point(49, -78);
const DOWN = Math.PI * 0.5;

function expression(tick: number) {
  if (tick < 47) return 1;
  if (tick < 91) return 0;
  if (tick < 156) return 2;
  return tick < 194 ? 0 : 2;
}

function cut(
  art: FuryArt,
  cell: number,
  label: string,
  px: number,
  py: number,
  size: number,
) {
  const part = new Sprite(art.gunner(cell));
  part.anchor.set(px / CELL, py / CELL);
  part.scale.set(size);
  part.label = label;
  return part;
}

// The elbow and knee are the lower and upper solutions of the two rigid-link chains.
class Joint {
  readonly base = new Point();
  readonly end = new Point();
  private readonly upper: Sprite;
  private readonly lower: Sprite;
  private readonly leg: boolean;

  constructor(art: FuryArt, layer: Container, leg: boolean, far: boolean) {
    this.leg = leg;
    this.upper = leg
      ? cut(art, 8, 'tiger thigh', 142, 66, 0.35)
      : cut(art, 6, 'bicep', 148, 82, 0.36);
    this.lower = leg
      ? cut(art, 9, 'combat boot', 125, 47, 0.31)
      : cut(art, 7, 'gun hand', 42, 145, 0.34);
    if (far) this.upper.tint = this.lower.tint = 0xc5aac2;
    layer.addChild(this.upper, this.lower);
  }

  private bend(x: number, y: number) {
    const { upper, lower, base, leg } = this;
    upper.position.copyFrom(base);
    upper.rotation = Math.atan2(y - base.y, x - base.x) - DOWN;
    upper.scale.y = Math.hypot(x - base.x, y - base.y) / (leg ? 188 : 182);
    lower.position.set(x, y);
  }

  /** Lead foot flat, rear toe braced. Work back from the tread to the knee as the belt pulls taut. */
  brace(p: SlingPose, rear: boolean, weight: number) {
    const boot = this.lower;
    const ground = (p.ground - p.y) / p.unit;
    const x = rear ? -52 : 78;
    const c = Math.cos(p.turn),
      s = Math.sin(p.turn);
    const pitch = (rear ? 1.03 - 1.3 * Math.min(0, p.turn) : 0) - p.turn;
    const height = rear ? 0.26 : 0.28;
    if (weight === 1) {
      boot.rotation = pitch;
      boot.scale.y = height;
    } else {
      const delta = pitch - boot.rotation;
      boot.rotation += Math.atan2(Math.sin(delta), Math.cos(delta)) * weight;
      boot.scale.y += (height - boot.scale.y) * weight;
    }
    const a = Math.cos(boot.rotation),
      b = Math.sin(boot.rotation);
    // The two tread points are offsets from the knee in the boot cell.
    const toe = (rear ? 96 : 20) * boot.scale.x;
    const sole = (rear ? 224 : 236) * boot.scale.y;
    const kneeX = x * c + ground * s - a * toe + b * sole;
    const kneeY = ground * c - x * s - b * toe - a * sole;
    if (weight === 1) return this.bend(kneeX, kneeY);
    const dx = boot.x - kneeX,
      dy = boot.y - kneeY;
    // Blend the free stride only above the floor, in the moving frame of the hips.
    const sink = Math.max(0, dx * s + dy * c);
    this.bend(
      kneeX + (dx - s * sink) * (1 - weight),
      kneeY + (dy - c * sink) * (1 - weight),
    );
  }

  /** The lower arm points across its cell. All other cuts hang from their upper joint. */
  solve() {
    const { lower, base, end, leg } = this;
    const dx = end.x - base.x,
      dy = end.y - base.y;
    const d = Math.max(1, Math.hypot(dx, dy));
    const bone = leg ? 65 : 58;
    const bend =
      ((leg ? -1 : 1) * Math.sqrt(Math.max(0, bone * bone - 0.25 * d * d))) / d;
    const x = (base.x + end.x) * 0.5 - dy * bend;
    const y = (base.y + end.y) * 0.5 + dx * bend;
    this.bend(x, y);
    lower.rotation = Math.atan2(end.y - y, end.x - x) - (leg ? DOWN : 0);
    const length = Math.hypot(end.x - x, end.y - y);
    if (leg) lower.scale.y = length / 232;
    else lower.scale.x = length / 180;
  }
}

/** Each plate stays registered to its painted socket while the stunt turns over the pony. */
export class BeltRider {
  readonly view = new Container({ label: 'sling axis' });
  readonly rider = new Container({ label: 'belt rider' });
  readonly muzzle = new Point();
  readonly eject = new Point();
  readonly belt = new Point();
  private readonly chest = new Container({ label: 'pink vest' });
  private readonly head = new Container({ label: 'neck' });
  private readonly barrel: Sprite;
  private readonly hair: Sprite;
  private readonly faces;
  private readonly legs;
  private readonly arms;
  private readonly scene: Container;
  private readonly target = new Point();

  constructor(art: FuryArt, scene: Container) {
    this.scene = scene;
    this.view.addChild(this.rider);
    const far = new Joint(art, this.rider, false, true);
    // The trailing thigh covers the open hem, in front of the shorts.
    const lead = new Joint(art, this.rider, true, true);
    this.rider.addChild(cut(art, 5, 'tiger trunks', 144, 92, 0.4));
    const rear = new Joint(art, this.rider, true, false);
    lead.base.set(29, 23);
    rear.base.set(-31, 27);
    this.legs = [lead, rear];
    this.rider.addChild(this.chest);
    this.hair = cut(art, 3, 'blond mullet', 213, 49, 0.53);
    this.chest.addChild(this.hair, cut(art, 4, 'bare chest', 149, 246, 0.56));
    this.bandolier(art);
    this.chest.addChild(this.head);
    this.faces = [0, 1, 2].map((i) =>
      this.head.addChild(cut(art, i, 'action face', 125, 242, 0.462)),
    );
    this.barrel = cut(art, 10, 'machine gun', 74, 129, 0.78);
    this.rider.addChild(this.barrel);
    this.arms = [far, new Joint(art, this.rider, false, false)];
    scene.addChild(this.view);
  }

  private bandolier(art: FuryArt) {
    this.chest.addChild(
      new Graphics()
        .moveTo(49, -109)
        .lineTo(-38, -10)
        .stroke({ color: 0x411225, width: 18 })
        .moveTo(49, -109)
        .lineTo(-38, -10)
        .stroke({ color: 0x0a8288, width: 13 }),
    );
    for (let i = 0; i < 9; i++) {
      const round = cut(art, 11, 'ammunition belt', 144, 175, 0.09);
      round.position.set(-41 + 9.3 * i, 5 + 0.23 * i * i - 0.85 * i);
      round.rotation = 0.045 * i;
      this.rider.addChild(round);
    }
    for (let i = 0; i < 11; i++) {
      const round = cut(art, 11, 'chest cartridge', 144, 175, 0.107);
      round.position.set(49 - 8.6 * i, -108 + 9.8 * i);
      round.rotation = -0.78;
      this.chest.addChild(round);
    }
  }

  private stride(p: SlingPose) {
    const march = Math.sin(p.tick * 0.245);
    const tuck = p.flight;
    const jump = 1 - p.entry;
    const planted = p.entry * (1 - ease.smoothstep((p.tick - 99) / 16));
    for (let i = 0; i < this.legs.length; i++) {
      const leg = this.legs[i];
      if (!leg) continue;
      const side = i ? -1 : 1;
      const dash = jump * march * side;
      const flail = Math.sin(0.19 * p.tick + 2 * i) * p.swing;
      const foot = side * (69 - 12 * tuck) + 43 * dash + flail * 36;
      const rise = 18 * Math.max(0, dash) + 38 * tuck + 17 * flail;
      leg.end.set(foot, 121 - rise - 12 * p.kick);
      if (planted < 1) leg.solve();
      if (planted > 0) leg.brace(p, i === 1, planted);
    }
  }

  private flex(p: SlingPose) {
    const t = p.tick;
    const strain = ease.smoothstep((t - 77) / 14);
    const lean =
      0.16 * (1 - p.entry) - 0.19 * p.kick - 0.13 * strain * (1 - p.swing);
    this.chest.rotation = lean;
    this.head.position.set(-4 + 5 * p.kick, -100 + 5 * p.kick);
    this.head.rotation =
      -0.08 + 0.15 * strain + 0.25 * p.kick + 0.24 * p.flight;
    this.hair.rotation =
      0.13 + 0.42 * p.kick + 0.61 * p.flight + 0.13 * Math.sin(t * 0.17);
    this.head.updateLocalTransform();
    this.head.localTransform.apply(NAPE, this.hair.position);
    const face = expression(t);
    for (let i = 0; i < this.faces.length; i++) {
      const image = this.faces[i];
      if (image) image.visible = i === face;
    }
  }

  private grip() {
    for (let i = 0; i < this.arms.length; i++) {
      const arm = this.arms[i];
      if (!arm) continue;
      this.rider.toLocal(i ? NEAR : FAR, this.chest, arm.base);
      this.rider.toLocal(i ? TRIGGER : GUARD, this.barrel, arm.end);
      arm.solve();
    }
  }

  private aim(p: SlingPose, px: number, py: number) {
    const gun = this.barrel;
    this.target.set(px, py);
    this.rider.toLocal(this.target, this.scene, this.target);
    const drop = 1 - ease.smoothstep((p.tick - 19) / 25);
    gun.position.set(
      -8 - 16 * p.kick - 41 * p.flight,
      -58 + (2 * p.swing - 1) * (6 * p.kick + 8 * p.lift) + 29 * p.flight,
    );
    const dy = this.target.y - gun.y;
    const dx = Math.max(48, this.target.x - gun.x);
    const pitch = Math.max(-1.12, Math.min(1.12, Math.atan2(dy, dx)));
    // The last victim is behind him. Keep the barrel tucked as the body rolls away.
    const tuck = ease.smoothstep((p.tick - 199) / 9);
    gun.rotation =
      pitch * (1 - p.flight) * (1 - tuck) -
      0.63 * drop -
      0.34 * p.flight -
      0.45 * tuck;
    const reach = Math.min(0.79, Math.max(0.53, Math.hypot(dx, dy) / 244));
    gun.scale.x = (reach + (0.79 - reach) * tuck) * (1 - 0.28 * p.flight);
    this.grip();
    this.scene.toLocal(MUZZLE, gun, this.muzzle);
    this.scene.toLocal(EJECT, gun, this.eject);
    this.scene.toLocal(BUCKLE, this.rider, this.belt);
  }

  /** Both hands stay on real sockets, including the inverted volley. */
  pose(p: SlingPose, px: number, py: number) {
    this.view.position.set(p.x, p.y);
    this.view.scale.set(p.side * p.unit, p.unit);
    this.rider.rotation = p.turn;
    this.stride(p);
    this.flex(p);
    this.aim(p, px, py);
  }
}
