import { Container, type MeshSimple, type Sprite } from 'pixi.js';
import { ease } from '../../../../../../packages/core/src/index';
import type { FuryArt } from '../../art';
import { SelfService, type CarvingFit } from './carve';
import { dinnerJoint, type BanquetArt } from './pieces';
import { banquetCutout } from './silhouettes';

/** Keep the iris rotating inside a socket that closes vertically. */
function socket(
  face: Container,
  parts: BanquetArt,
  x: number,
  y: number,
  size: number,
) {
  const lid = face.addChild(new Container({ x, y, label: 'eyelid' }));
  const eye = dinnerJoint(lid, parts.frame('eye'), 0, 0, 21, 22);
  eye.scale.set(size);
  return { lid, eye };
}

function blink(t: number) {
  const phase = t % 3.8;
  return ease.smoothstep(Math.abs(phase - 2.15) / 0.11);
}

class SideEye {
  readonly head: Container;
  private readonly near;
  private readonly far;
  private readonly left: Sprite;
  private readonly right: Sprite;

  constructor(body: Container, parts: BanquetArt) {
    this.head = body.addChild(
      new Container({ label: 'sleeper', x: 565, y: 565 }),
    );
    this.head.pivot.set(565, 565);
    banquetCutout(this.head, parts, 'head', 548, 496, 0, 0);
    this.left = dinnerJoint(
      this.head,
      parts.frame('moustache'),
      664,
      568,
      100,
      28,
    );
    this.right = dinnerJoint(
      this.head,
      parts.frame('whisker'),
      674,
      566,
      10,
      30,
    );
    this.far = socket(this.head, parts, 665, 540, 0.56);
    this.near = socket(this.head, parts, 636, 544, 0.78);
  }

  look(
    t: number,
    awake: number,
    shout: number,
    pressed: number,
    impact: number,
  ) {
    const breath = Math.sin(2.45 * t);
    this.head.y = 565 + 9 * (1 - awake) * (1 - pressed);
    this.head.rotation =
      -0.022 * breath -
      0.36 * awake -
      0.2 * shout -
      0.13 * impact +
      pressed * 0.09;
    const open = awake * blink(t) * (1 + 0.15 * impact);
    this.near.lid.scale.y = open;
    this.far.lid.scale.y = open;
    this.near.lid.visible = open > 0.17;
    this.far.lid.visible = open > 0.17;
    const glance = Math.sin(2.8 * t) * 0.48 - 1.93 - pressed * 0.4;
    this.near.eye.rotation = glance;
    this.far.eye.rotation = glance - 0.3;
    const sniff = 0.08 * breath + 0.14 * shout - pressed * 0.25;
    this.left.rotation = sniff + 0.08 * Math.sin(12 * t);
    this.right.rotation = -sniff - 0.1 * Math.sin(12 * t - 0.7);
  }
}

class Drumstick {
  readonly leg: MeshSimple;
  private readonly toe: number;
  private readonly length: number;
  private readonly offsetX: number;
  private readonly offsetY: number;

  constructor(body: Container, parts: BanquetArt, near: boolean) {
    this.leg = near
      ? banquetCutout(body, parts, 'near drumstick', 300, 545, 136, 137)
      : banquetCutout(body, parts, 'far drumstick', 371, 488, 91, 88);
    const dx = near ? -81 : -33;
    const dy = near ? -131 : -80;
    this.toe = Math.atan2(dy, dx);
    this.length = Math.sqrt(dx * dx + dy * dy);
    this.offsetX = near ? -220 : -125;
    this.offsetY = near ? -21 : -7;
  }

  /** Target the actual tilted rim from the hip, in the squashed breast's local space. */
  strike(body: Container, cover: MeshSimple, idle: number, strength: number) {
    if (strength <= 0) {
      this.leg.rotation = idle;
      this.leg.scale.set(1);
      return;
    }
    const cos = Math.cos(cover.rotation);
    const sin = Math.sin(cover.rotation);
    const x = cover.x + this.offsetX * cos - this.offsetY * sin;
    const y = cover.y + this.offsetX * sin + this.offsetY * cos;
    const dx = (x - body.x) / body.scale.x + body.pivot.x - this.leg.x;
    const dy = (y - body.y) / body.scale.y + body.pivot.y - this.leg.y;
    const reach = Math.sqrt(dx * dx + dy * dy) / this.length;
    const compression = Math.min(1.1, Math.max(0.86, reach));
    this.leg.rotation =
      idle + (Math.atan2(dy, dx) - this.toe - idle) * strength;
    this.leg.scale.set(1 + (compression - 1) * strength);
  }
}

/** The roast wakes up and starts kicking back. The rim of the actual tray covers its belly. */
export class SleepingRoast {
  private readonly body: Container;
  private readonly face: SideEye;
  private readonly near: Drumstick;
  private readonly far: Drumstick;
  private readonly service: SelfService;

  constructor(parent: Container, parts: BanquetArt, art: FuryArt) {
    this.body = parent.addChild(new Container({ label: 'poultry' }));
    this.body.pivot.set(442, 636);
    this.far = new Drumstick(this.body, parts, false);
    this.near = new Drumstick(this.body, parts, true);
    banquetCutout(this.body, parts, 'roast', 240, 436, 0, 0);
    this.service = new SelfService(this.body, art);
    this.face = new SideEye(this.body, parts);
  }

  carve(age: number, road: number, table: CarvingFit) {
    // The breast must stay on the tray even if the print covers an ultrawide screen.
    const skid = ease.smoothstep((age - 0.07) / 0.41);
    this.body.x += skid * Math.min(355, table.joint - this.near.leg.x);
    this.service.frame(age, road, this.near.leg, table);
  }

  /** Keep the weight on the plate. Only contact compresses the breast. */
  recoil(
    t: number,
    awake: number,
    shout: number,
    pressed: number,
    impact: number,
  ) {
    this.body.position.set(
      442 + 2.7 * Math.sin(3.9 * t) * awake,
      636 - 4 * impact,
    );
    this.body.scale.set(1 + 0.046 * pressed, 1 - 0.24 * pressed);
    this.face.look(t, awake, shout, pressed, impact);
  }

  kick(
    cover: MeshSimple,
    t: number,
    panic: number,
    ready: number,
    first: number,
    left: number,
    right: number,
  ) {
    const kickL = Math.max(first, ready * left);
    const kickR = Math.max(first, ready * right);
    const scramble = 0.27 * Math.sin(t * 16.2) * panic;
    const twitch = Math.sin(t * 4.12) * 0.061;
    const fold = -0.29 * ready;
    const restL = fold + scramble + twitch + (1 - ready) * left * 0.2;
    const restR = fold - scramble - twitch + (1 - ready) * right * 0.24;
    this.near.strike(this.body, cover, restL, kickL);
    this.far.strike(this.body, cover, restR, kickR);
  }
}
