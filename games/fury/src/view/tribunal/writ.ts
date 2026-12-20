import { Container, Point, type Sprite } from 'pixi.js';
import { ease } from '../../../../../packages/core/src/index';
import type { Side } from '../../sim/types/types';
import type { FuryArt } from '../art';
import { pictureOf, stuntProp } from '../gear/acts';
import type { Layout } from '../stage';
import { Magistrate } from './outfit';

const ROBES = ['red', 'queen', 'general'] as const;
const HAIRLINE = new Point(10, -43);

/** World marks shared by the disc and its three incoming wigs. */
export function writMark(p: number, side: Side, low: number, out: Point) {
  const flight = ease.linear((p - 0.24) / 0.76);
  out.set(side * (162 - 307 * flight), -low - 7 * Math.sin(Math.PI * flight));
}

class Captive {
  readonly judge;
  private readonly i;
  private readonly crest;
  private readonly tuft;
  private readonly there = new Point();
  private readonly head = new Point();
  private readonly target = new Point();
  constructor(
    art: FuryArt,
    role: (typeof ROBES)[number],
    stage: Container,
    hair: Container,
  ) {
    const judge = (this.judge = new Magistrate(art, role));
    this.i = ROBES.indexOf(role);
    stage.addChild(judge.view);
    this.tuft =
      role === 'general'
        ? stuntProp(art, 'tribunal', judge.neck, 11, 64, 'whiskers')
        : null;
    hair.addChild(judge.wig);
    this.crest = judge.wig.scale.x;
  }

  recoil(t: number, p: number, tail: number) {
    const { judge, i } = this;
    const twitch = Math.sin(19 * t - 1.6 * i);
    const wind = ease.smoothstep((p - i * 0.09) / 0.16);
    const duck = wind * (1 - ease.outBack(tail / 0.34));
    const recoil = 8 * duck + 3 * twitch;
    const lean = 0.1 * twitch + 0.37 * duck;
    judge.view.position.set((i - 1) * 84, -5 + duck * 9 + 3 * twitch);
    judge.view.rotation = 0.08 * twitch + 0.21 * duck;
    judge.react(t - i * 0.09, tail > 0.15, recoil, lean);
    judge.arm.position.set(-23 - 3 * twitch, -41 + 3 * twitch);
    judge.arm.rotation = -0.25 + 0.24 * twitch - (i === 0 ? 1.82 : 0.6) * duck;
    if (i === 1) judge.arm.scale.x = 0.48 + 0.12 * twitch;
    if (this.tuft) {
      this.tuft.position.set(-15, -21);
      this.tuft.rotation = 0.14 * twitch - 0.5 * duck;
    }
  }

  fling(
    t: number,
    p: number,
    tail: number,
    side: Side,
    fit: number,
    low: number,
    home: Magistrate,
  ) {
    const { judge, i, there, head, target } = this;
    const { wig } = judge;
    if (!wig.parent) return;
    wig.parent.toLocal(HAIRLINE, judge.neck, head);
    wig.parent.toLocal(HAIRLINE, home.neck, there);
    const impact = 0.42 + 0.21 * i;
    const release = 0.015 + 0.072 * i;
    const shoot = ease.outQuad((p - release) / (impact - release));
    const fly = ease.linear((p - impact - 0.055) / 0.4 + tail * 1.9);
    const land = ease.smoothstep((tail - 0.06) / 0.24);
    writMark(Math.min(impact + 0.065, Math.max(p, impact)), side, low, target);
    const arc = 4 * shoot * (1 - shoot);
    const x = head.x + (target.x - head.x) * shoot + side * (1 - i) * 94 * fly;
    const y =
      head.y +
      (target.y - head.y) * shoot -
      26 * arc -
      (i === 1 ? 20 : 79) * fly;
    wig.position.set(x + (there.x - x) * land, y + (there.y - y) * land);
    const launch = 1 - ease.smoothstep((tail - 0.045) / 0.2);
    const spin = shoot * Math.PI * 2 + fly * (i === 1 ? -4 : 5) * launch;
    wig.rotation =
      spin + (i === 0 ? 0.53 : 0.15) + 0.1 * Math.sin(t * 15 + i) + 0.39 * land;
    wig.anchor.y = 0.5 + 0.17 * shoot * launch;
    const size = this.crest * fit * (1 + shoot * launch * 0.27);
    wig.scale.set(-side * size, size * (i === 0 ? 0.68 : 1));
  }
}

/** Three individual judges and a flying mahogany desk. Hair is in front of the passing culprit. */
export class CapturedCourt {
  readonly platform = new Container({ label: 'stolen rostrum' });
  readonly hair = new Container({ label: 'powder shot' });
  private readonly judges;
  private readonly desk: Sprite;
  private fit = 1;
  low = 178;
  fired = 0;

  constructor(art: FuryArt) {
    this.judges = ROBES.map(
      (role) => new Captive(art, role, this.platform, this.hair),
    );
    this.desk = this.platform.addChild(
      pictureOf(art.stuntProp('LLRR', 7), 107),
    );
    this.desk.label = 'mahogany';
    this.desk.width = 277;
    this.desk.position.y = 18;
  }

  stage(layout: Layout, time: number, side: Side, p: number, tail: number) {
    const { span, ground, zoom, board } = layout;
    const room = (ground - board.bottom) / zoom;
    const fit = Math.min(1, span / 369, Math.max(0.64, room / 261));
    this.fit = fit;
    // The winged verdict owns the space above the roll, the pony the lane below.
    this.low = Math.min(196, Math.max(113, 0.4 * room - 49));
    const perch = Math.min(229, span * 0.52);
    const exit = ease.inQuad((tail - 0.34) / 0.25);
    const haul = ease.outCubic(Math.max(time / 0.46, p / 0.35));
    const jump = Math.sin(haul * Math.PI);
    const swing = Math.sin(time * 6);
    const snag =
      Math.sin(Math.PI * ease.linear((time - this.fired) / 0.23)) * (1 - p);
    const spring = ease.smoothstep(p / 0.29);
    const fly = ease.smoothstep((tail - 0.03) / 0.24);
    const x =
      (span + 164) * (1 - haul) +
      (perch - 7 * swing) * haul +
      4 * spring +
      2 * fly -
      23 * snag;
    const y = Math.min(
      149,
      room - 168 * fit,
      (ground - layout.sky.bottom) / zoom - 139 * fit,
    );
    this.platform.scale.set(-side * fit, fit);
    this.platform.position.set(
      -side * x,
      -y +
        16 * jump +
        4 * swing +
        6 * snag +
        (y - 65) * spring -
        12 * fly +
        240 * exit,
    );
    this.platform.rotation =
      side *
      (0.055 * swing -
        0.16 * snag +
        0.31 * jump -
        0.16 * spring +
        0.23 * fly +
        0.43 * exit);
    this.desk.rotation = 0.023 * Math.sin(time * 12) + 0.04 * jump;
    for (const judge of this.judges) judge.recoil(time, p, tail);
  }

  fire(t: number, p: number, tail: number, side: Side) {
    for (let i = 0; i < this.judges.length; i++) {
      const here = this.judges[i];
      const next = this.judges[(i + 1) % this.judges.length];
      if (here && next)
        here.fling(t, p, tail, side, this.fit, this.low, next.judge);
    }
  }
}
