import { Container, type Sprite } from 'pixi.js';
import { ease, type Tier } from '../../../../../../packages/core/src/index';
import { midwayArc, midwayJoint } from '../midway/mechanism';
import type { MidwaySheet } from '../midway/pages';
import type { MidwayWreck } from '../midway/wreck';

const THROW = 0.63;

class Executor {
  readonly cork: Sprite;
  private readonly curl: Sprite;
  private readonly x: number;
  private readonly side: number;

  constructor(parent: Container, art: MidwaySheet, x: number, side: number) {
    this.side = side;
    this.x = x;
    this.curl = midwayJoint(parent, art, 'curl', x, 503, 18, 34);
    this.cork =
      side === 0
        ? midwayJoint(parent, art, 'wig', x, 0, 45, 45)
        : midwayJoint(parent, art, 'clerk', x, 0, 30, 30);
    this.cork.label = side < 0 ? 'plaintiff' : side > 0 ? 'defendant' : 'wig';
  }

  frame(lift: number, time: number, tilt: number, lean: number) {
    const dx = 7 * Math.sin(3.3 * time + this.side) + 9 * tilt + lean;
    const y = 535 - lift;
    this.cork.position.set(this.x + dx, y);
    this.cork.rotation = 0.13 * Math.sin(8.4 * time + this.side) + 0.14 * tilt;
    this.cork.scale.x = this.side > 0 ? -1 : 1;
    this.cork.visible = lift > 1;
    this.curl.visible = lift > 42;
    this.curl.rotation = Math.atan2(dx, 503 - y);
    this.curl.scale.y = Math.sqrt(dx * dx + (503 - y) * (503 - y)) / 30;
  }
}

/** One carved family egg. The probate court living inside springs out in order of seniority. */
export class NestingCourt {
  readonly view = new Container({ label: 'The Family Crypt' });
  private readonly egg = this.view.addChild(new Container());
  private readonly lid: Sprite;
  private readonly judge: Executor;
  private readonly plaintiff: Executor;
  private readonly defendant: Executor;
  private readonly document: Sprite;
  private readonly quill: Sprite;

  constructor(art: MidwaySheet) {
    midwayJoint(this.egg, art, 'interior', 899, 470);
    this.lid = midwayJoint(this.egg, art, 'vault', 1116, 493, 241, 149);
    this.plaintiff = new Executor(this.egg, art, 937, -1);
    this.defendant = new Executor(this.egg, art, 1058, 1);
    this.judge = new Executor(this.egg, art, 993, 0);
    this.document = midwayJoint(this.egg, art, 'summons', 0, 0, 46, 48);
    this.quill = midwayJoint(this.egg, art, 'quill', 0, 0, 4, 56);
    midwayJoint(this.egg, art, 'bow', 875, 474);
    this.egg.pivot.set(1116, 648);
    this.egg.position.copyFrom(this.egg.pivot);
  }

  /** The egg stands on the same sill even when the short camera clips the open lid. */
  fitSky(top: number, visible: number) {
    this.egg.scale.set(Math.min(1, (648 + 1024 * top) / 348));
    const steps = Math.min(192, Math.max(0, 768 * visible - 198));
    this.egg.x = 1116 + steps * (1 - ease.smoothstep((visible - 0.7) / 0.24));
  }

  private overrule(w: MidwayWreck | null, tier: Tier) {
    const live = w !== null && w.entered > 0;
    this.document.visible = live;
    this.quill.visible = live && tier < 2;
    if (!live) return;
    const u = ease.linear(w.releaseAge / THROW);
    const toss = midwayArc(u, 1);
    const wig = this.judge.cork;
    const c = Math.cos(wig.rotation);
    const s = Math.sin(wig.rotation);
    // The wax seal sticks in the left-hand curls, leaving the judge free to scream.
    const pinX = wig.x - 25 * c + 16 * s;
    const pinY = wig.y - 25 * s - 16 * c;
    const x = 981 + 45 * w.power + 15 * w.swing;
    const y = 544 - w.entered * (60 + 16 * w.power + 22 * w.lift);
    const tilt = 0.22 - 0.59 * w.power + 0.43 * w.swing;
    const stuck =
      wig.rotation -
      0.32 +
      0.47 * w.swing +
      0.5 * midwayArc(w.releaseAge - THROW, 0.25);
    this.document.position.set(
      x + (pinX - x) * u - 32 * toss,
      y + (pinY - y) * u - 42 * toss,
    );
    this.document.rotation = tilt + (stuck - tilt + 2 * Math.PI) * u;
    if (!this.quill.visible) return;
    const clerk = this.defendant.cork;
    this.quill.position.set(
      x - 12 + (clerk.x - x + 14) * u,
      y - 4 + (clerk.y - y + 7) * u - 31 * toss,
    );
    this.quill.rotation = 0.4 * w.swing - 0.2 + 1.21 * u;
  }

  /** The counsel on each side objects independently, including when both kicks land. @hot */
  frame(time: number, tier: Tier, wreck: MidwayWreck | null) {
    const t = time % 4.62;
    const hinge =
      ease.outBack((t - 0.34) / 0.82) - ease.inCubic((t - 2.86) / 0.68);
    const rattle = midwayArc(t - 3.54, 0.24) + 0.42 * midwayArc(t - 3.78, 0.18);
    const opening = 0.91 * hinge + 0.12 * rattle;
    const raised =
      wreck?.mix(opening, 1.11 + 0.08 * Math.sin(3.4 * time)) ?? opening;
    const kick = wreck?.lift ?? 0;
    this.lid.rotation = raised + 0.19 * kick;
    const pop =
      ease.outBack((t - 0.66) / 0.74) - ease.inQuad((t - 2.37) / 0.71);
    const height = pop * (95 + 6 * Math.sin(7.4 * time));
    const live = wreck?.entered ?? 0;
    const pull = live * (28 + 42 * (wreck?.power ?? 0));
    const catchWill = midwayArc((wreck?.releaseAge ?? -1) - THROW, 0.24);
    this.judge.frame(
      wreck?.mix(height, 114 + 13 * kick - 17 * catchWill) ?? height,
      time,
      (wreck?.swing ?? 0) + 1.6 * catchWill,
      pull,
    );
    const left = wreck?.left.pulse ?? 0;
    const right = wreck?.right.pulse ?? 0;
    this.plaintiff.frame(
      live * (84 + 7 * Math.sin(4.6 * time) + 37 * left),
      time,
      left,
      -10 * left,
    );
    this.defendant.frame(
      live * (68 + 8 * Math.sin(4.6 * time + 2) + 35 * right),
      time,
      -right,
      0.76 * pull + 13 * right,
    );
    this.overrule(wreck, tier);
  }
}
