import { Container, type Sprite } from 'pixi.js';
import { ease, type Tier } from '../../../../../../packages/core/src/index';
import { midwayArc, midwayAxle, midwayJoint, midwayMount } from './mechanism';
import type { MidwaySheet } from './pages';
import type { MidwayWreck } from './wreck';

const PERIOD = 1.54;
const GROWTH = 1.106;

/** This belt recedes toward a vanishing point. The gaps grow in the same ratio as shell width. */
class EggQueue {
  private readonly queue: Sprite[] = [];
  private readonly bases: Sprite[] = [];
  private readonly rollers: Container[] = [];
  readonly stain: Sprite;

  constructor(layer: Container, art: MidwaySheet) {
    const past = layer.addChild(new Container());
    const sequence = ['blue', 'pink', 'cream', 'amber'] as const;
    for (let i = 0; i < 5; i++) {
      for (const name of sequence) {
        const sprite = midwayJoint(past, art, name, 0, 0, 37, 58);
        sprite.label = 'queue';
        this.queue.push(sprite);
      }
    }
    // The sheet stops at the rail. Turn the same surface around its cut
    // edge to close the six nearest eggs only while they clear the lip.
    for (let i = 0; i < 6; i++) {
      const base = midwayJoint(past, art, 'cream', 0, 0, 37, 54);
      base.label = 'shell base';
      base.visible = false;
      this.bases.push(base);
    }
    this.stain = midwayJoint(layer, art, 'spot', 0, 0, 14, 14);
    this.roller(layer, art, 824.5, 616, 1);
    this.roller(layer, art, 760.5, 622.2, 0.9);
    this.roller(layer, art, 703.5, 627.7, 0.8);
    this.roller(layer, art, 653.5, 631, 0.73);
    this.roller(layer, art, 615.5, 633.5, 0.66);
    this.roller(layer, art, 577.5, 637, 0.61);
    midwayJoint(layer, art, 'rail', 370, 525);
    midwayJoint(layer, art, 'station', 932, 416);
  }

  private roller(
    layer: Container,
    art: MidwaySheet,
    x: number,
    y: number,
    k: number,
  ) {
    const spindle = midwayAxle(
      layer,
      x,
      y,
      0.535 * k,
      -0.03 * k,
      -0.05 * k,
      0.58 * k,
    );
    midwayJoint(spindle, art, 'idler', 0, 0, 23, 23);
    this.rollers.push(spindle);
    midwayJoint(layer, art, 'shaft', x, y, 13, 13).scale.set(k);
  }

  private advanceQueue(index: number, advance: number) {
    const jolt = Math.sin(Math.PI * 2 * advance) * 0.061;
    let offset = 108 * Math.pow(GROWTH, advance);
    for (let i = 0; i < this.queue.length; i++) {
      const shell = this.queue[(i - index + 20) % 20];
      if (shell) {
        shell.zIndex = i;
        shell.visible = i < 19;
        shell.x = 267 + offset;
        shell.y = 713.4 - 0.188 * shell.x;
        shell.rotation = jolt;
        const k = offset / 553;
        shell.scale.set(k, k * (i === 0 ? advance : 1));
      }
      offset *= GROWTH;
    }
  }

  /** A single travelling jolt follows the physical station even while the queue indexes. @hot */
  private spill(age: number) {
    for (const shell of this.queue) {
      const z = shell.scale.x;
      const local = age - 0.31 - Math.max(0, 1.22 - z) * 0.46;
      const up = midwayArc(local, 0.43);
      const skip = midwayArc(local - 0.43, 0.19);
      const free = ease.smoothstep((z - 0.73) / 0.16);
      shell.y -= z * (9 * up + free * (106 * up + 23 * skip));
      shell.rotation += 0.06 * up + free * (0.66 * up - 0.23 * skip);
      const base = this.bases[shell.zIndex - 13];
      if (!base || free * (up + skip) <= 0) continue;
      base.visible = true;
      base.zIndex = shell.zIndex - 0.1;
      base.texture = shell.texture;
      base.position.copyFrom(shell.position);
      base.scale.set(z, 0.84 * z);
      base.rotation = shell.rotation + Math.PI;
    }
  }

  frame(t: number, tier: Tier, beltAge: number | undefined) {
    const index = Math.floor(t);
    const advance = ease.smoothstep((t - index) / 0.79);
    this.advanceQueue(index, advance);
    for (const base of this.bases) base.visible = false;
    if (beltAge !== undefined && beltAge < 1.5) this.spill(beltAge);
    for (let i = 0; i < this.rollers.length; i++) {
      const axle = this.rollers[i];
      if (!axle) continue;
      axle.visible = tier < 2 || i < 3;
      axle.rotation = (index + advance) * Math.PI * 2;
    }
    const hit = midwayArc(t - 2.07, 1.22);
    const target = this.queue[15];
    this.stain.visible = hit > 0;
    if (!target) return;
    this.stain.scale.set(1.87 * hit, 1.73 * hit);
    if (beltAge === undefined)
      this.stain.position.set(target.x + 12, target.y - 56);
    else this.mark(target);
  }

  /** Keep one fleck on the shoulder of the tumbling shell. @hot */
  private mark(target: Sprite) {
    const c = Math.cos(target.rotation),
      r = Math.sin(target.rotation);
    const dx = 10 * target.scale.x,
      dy = -46 * target.scale.y;
    this.stain.position.set(
      target.x + c * dx - r * dy,
      target.y + r * dx + c * dy,
    );
  }
}

/** The egg in the clamp gets the hiccups. One spotless neighbor catches the consequences. */
export class YolkBelt {
  readonly view = new Container({ label: 'The Yolk Belt' });
  private readonly belt: EggQueue;
  private readonly yolk: Container;
  private readonly eyes: Sprite;
  private readonly mouth: Sprite;
  private readonly spit: Sprite;
  private readonly spray: Sprite;
  private readonly spitBack: Sprite;
  private readonly spitLeft: Sprite;
  private readonly hat: Sprite;

  constructor(art: MidwaySheet) {
    this.belt = new EggQueue(this.view, art);
    this.yolk = midwayMount(this.view, art, 'orb', 1014, 539, 47, 47);
    this.eyes = midwayJoint(this.yolk, art, 'eyes', 41, 39, 26, 25);
    this.mouth = midwayJoint(this.yolk, art, 'kiss', 25, 61, 23, 22);
    midwayJoint(this.view, art, 'front', 925, 508);
    this.spit = midwayJoint(this.view, art, 'spot', 0, 0, 14, 14);
    this.spray = midwayJoint(this.view, art, 'burst', 0, 0, 15, 43);
    this.spitBack = midwayJoint(this.view, art, 'burst', 1060, 537, 15, 43);
    this.spitLeft = midwayJoint(this.view, art, 'burst', 971, 537, 15, 43);
    this.hat = midwayJoint(this.view, art, 'helmet', 0, 0, 50, 48);
  }

  private jam(w: MidwayWreck | null) {
    this.hat.visible =
      this.spitBack.visible =
      this.spitLeft.visible =
        w !== null;
    if (!w) return;
    this.yolk.rotation += 0.23 * w.swing;
    this.yolk.y -= 8 * w.lift;
    const height = w.lift * (16 + 16 * w.power);
    this.hat.x = w.mix(880, 1016 + 20 * w.swing);
    this.hat.y = w.mix(536, 448 - height) - 110 * w.impact;
    this.hat.rotation = -0.19 + 0.48 * w.swing + 2 * Math.PI * w.entered;
    this.hat.scale.set(1.14 * ease.outQuad(w.entered * 3));
    const l = w.left.flight,
      r = w.right.flight;
    const left = midwayArc(l, 1),
      right = midwayArc(r, 1);
    this.spitLeft.visible = left > 0;
    this.spitLeft.position.set(971 - 129 * l, 536 - 29 * l - 55 * left);
    this.spitLeft.scale.set(-1.28 * left, 1.05 * left);
    this.spitLeft.rotation = 0.85 - 1.95 * l;
    this.spitBack.visible = right > 0;
    this.spitBack.position.set(1060 + 114 * r, 536 - 9 * r - 61 * right);
    this.spitBack.scale.set(1.28 * right, 1.05 * right);
    this.spitBack.rotation = -0.86 + 1.92 * r;
  }

  /** The shell stays clamped. The yolk spins in it and finds the audience again. @hot */
  private rightFace(age: number) {
    const whip = ease.smoothstep((age - 0.32) / 0.42);
    const overshoot = midwayArc(age - 0.74, 0.27);
    const catchUp = midwayArc(age - 1.01, 0.17);
    this.yolk.rotation += Math.PI * whip + 0.34 * overshoot - 0.09 * catchUp;
    const startle = midwayArc(age - 0.27, 0.85);
    this.yolk.y -= startle * 12;
    this.eyes.scale.y += startle * 0.27;
    this.mouth.scale.y += startle * 0.71;
    this.mouth.scale.x += startle * 0.39;
    // The belt reflects vertically. On the blink the pupils turn back to
    // the queue, otherwise the recovered face spits through its own cheek.
    const turn = 1 - 2 * ease.smoothstep((age - 0.42) / 0.22);
    const side = turn < 0 ? -1 : 1;
    const blink = midwayArc(age - 0.46, 0.14);
    const pivot = this.yolk.pivot.x;
    this.eyes.x = pivot + (this.eyes.x - pivot) * turn;
    this.mouth.x = pivot + (this.mouth.x - pivot) * turn;
    this.eyes.scale.y *= 1 - blink * 0.94;
    this.eyes.scale.x *= side;
    this.mouth.scale.x *= side * (1 - blink * 0.6);
  }

  /** The moving mouth, the spray and the next shell must stay connected on the turn. @hot */
  private aim(flight: number, arc: number) {
    const face = this.yolk;
    const dx = (this.mouth.x - face.pivot.x) * face.scale.x;
    const dy = (this.mouth.y - face.pivot.y) * face.scale.y;
    const c = Math.cos(face.rotation);
    const r = Math.sin(face.rotation);
    const fromX = face.x + c * dx - r * dy;
    const fromY = face.y + r * dx + c * dy;
    this.spit.position.set(
      fromX + (this.belt.stain.x - fromX) * flight,
      fromY + (this.belt.stain.y - fromY) * flight - 73 * arc,
    );
  }

  /** The lamp stays steady. All motion is in the belt, rollers and cracked shell. @hot */
  frame(time: number, tier: Tier, wreck: MidwayWreck | null, beltAge?: number) {
    const advance = wreck ? (wreck.left.travel + wreck.right.travel) * 0.15 : 0;
    const t = (time / PERIOD + advance) % 4;
    this.belt.frame(t, tier, beltAge);
    const breath = midwayArc(t - 0.89, 0.81);
    const hiccup = midwayArc(t - 1.54, 0.51) + 0.32 * midwayArc(t - 2.05, 0.29);
    const blink = midwayArc(t - 0.34, 0.13) + midwayArc(t - 2.25, 0.18);
    this.yolk.position.set(
      1016 + 4 * breath - 13 * hiccup,
      539 + 5 * breath - 13 * hiccup + 1.66 * Math.sin(time * 3.1),
    );
    this.yolk.rotation = 0.12 * breath - 0.23 * hiccup;
    this.yolk.scale.set(1 + 0.16 * breath, 1 - 0.09 * breath + 0.13 * hiccup);
    this.eyes.position.set(38 - 4 * hiccup, 39 - 3 * hiccup);
    this.eyes.scale.set(1.06, 0.81 * (1 - 0.95 * blink));
    this.mouth.scale.set(0.42 + 0.35 * hiccup, 0.43 + 0.36 * breath);
    this.mouth.x = 28 - 12 * hiccup;
    const flight = ease.linear((t - 1.74) / 0.34);
    const arc = midwayArc(flight, 1);
    this.spit.visible = arc > 0;
    this.spit.position.set(962 - 89 * flight, 532 - 53 * flight - 73 * arc);
    this.spit.scale.set(1.04 * arc, 1.19 * arc);
    const splash = midwayArc(t - 2.056, 0.29);
    this.spray.visible = splash > 0;
    this.spray.position.set(869 + 10 * splash, 480 - 21 * splash);
    this.spray.scale.set(-1.21 * splash, 1.04 * splash);
    this.jam(wreck);
    if (beltAge !== undefined) {
      this.rightFace(beltAge);
      if (this.spit.visible) this.aim(flight, arc);
      if (this.spray.visible)
        this.spray.position.copyFrom(this.belt.stain.position);
    }
  }
}
