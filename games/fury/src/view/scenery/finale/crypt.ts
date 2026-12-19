import { Container, type Sprite } from 'pixi.js';
import { ease, type Tier } from '../../../../../../packages/core/src/index';
import { midwayArc, midwayJoint } from '../midway/mechanism';
import type { MidwaySheet } from '../midway/pages';
import type { MidwayWreck } from '../midway/wreck';

class Executor {
  private readonly cork: Sprite;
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

  frame(lift: number, time: number, tilt: number) {
    const dx = 7 * Math.sin(3.3 * time + this.side) + 9 * tilt;
    const y = 535 - lift;
    this.cork.position.set(this.x + dx, y);
    this.cork.rotation = 0.13 * Math.sin(8.4 * time + this.side) + 0.14 * tilt;
    this.cork.scale.x = this.side > 0 ? -1 : 1;
    this.cork.visible = lift > 1;
    this.curl.visible = lift > 42;
    this.curl.rotation = Math.atan2(dx, 503 - y);
    this.curl.scale.y = (503 - y) / 30;
  }
}

/** One carved family egg. The probate court living inside springs out in order of seniority. */
export class NestingCourt {
  readonly view = new Container({ label: 'The Family Crypt' });
  private readonly lid: Sprite;
  private readonly judge: Executor;
  private readonly plaintiff: Executor;
  private readonly defendant: Executor;
  private readonly document: Sprite;
  private readonly quill: Sprite;

  constructor(art: MidwaySheet) {
    midwayJoint(this.view, art, 'interior', 899, 470);
    this.lid = midwayJoint(this.view, art, 'vault', 1116, 493, 241, 149);
    this.plaintiff = new Executor(this.view, art, 937, -1);
    this.defendant = new Executor(this.view, art, 1058, 1);
    this.judge = new Executor(this.view, art, 993, 0);
    this.document = midwayJoint(this.view, art, 'summons', 0, 0, 32, 32);
    this.quill = midwayJoint(this.view, art, 'quill', 0, 0, 4, 56);
    midwayJoint(this.view, art, 'bow', 875, 474);
  }

  private overrule(time: number, wreck: MidwayWreck | null, tier: Tier) {
    const u = wreck ? (wreck.elapsed * 0.77) % 1 : 0;
    const leg = wreck?.swing ?? 0;
    const air = midwayArc(u, 1);
    this.document.visible = u > 0;
    this.quill.visible = u > 0 && tier < 2;
    this.document.position.set(949 + 105 * u + leg * 13, 524 - 175 * air);
    this.document.rotation = u * 6.28 - 0.44;
    this.quill.position.set(1051 - u * 112, 522 - air * 128);
    this.quill.rotation = 0.41 * Math.sin(8 * time) + u * 3.6;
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
    this.judge.frame(wreck?.mix(height, 109 + 13 * kick) ?? height, time, 0);
    const live = wreck?.entered ?? 0;
    const left = wreck?.left.pulse ?? 0;
    const right = wreck?.right.pulse ?? 0;
    this.plaintiff.frame(
      live * (84 + 7 * Math.sin(4.6 * time) + 37 * left),
      time,
      left,
    );
    this.defendant.frame(
      live * (68 + 8 * Math.sin(4.6 * time + 2) + 35 * right),
      time,
      -right,
    );
    this.overrule(time, wreck, tier);
  }
}
