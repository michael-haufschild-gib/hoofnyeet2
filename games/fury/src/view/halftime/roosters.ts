import { Container, Graphics, type Sprite } from 'pixi.js';
import { ease } from '../../../../../packages/core/src/index';
import type { Enemy, FuryEvent, FuryState, Side } from '../../sim/types/types';
import type { FuryArt } from '../art';
import { stuntProp } from '../gear/acts';

const RAIL = -126;
const BEAK = RAIL - 65;
const SMACK = 0.2;

function fencePost() {
  const post = new Graphics()
    .poly([-13, 0, -13, -84, -2, -99, 13, -85, 13, 0])
    .fill(0xe5a762)
    .stroke({ width: 4, color: 0x351b16 })
    .poly([-9, -82, -4, -89, -6, -24])
    .fill(0xffeda6)
    .poly([8, -84, 11, -83, 11, -1, 3, -1])
    .fill(0xa7563e)
    .circle(0, -15, 6)
    .fill(0x351b16)
    .circle(0, -16, 4)
    .fill(0xaeab99)
    .circle(-2, -17, 1.7)
    .fill(0xfaffeb);
  post.label = 'rebound date';
  post.visible = false;
  return post;
}

function drumstick(art: FuryArt, layer: Container, tag: 'near' | 'far') {
  const foot = stuntProp(art, 'halftime', layer, 10, 48, tag);
  foot.anchor.set(0.56, 0.11);
  return foot;
}

/** The local origin is the very tip of the beak, so the thrust can't open a gap on impact. */
class Cockerel {
  readonly view = new Container();
  readonly side: Side;
  private readonly legs: [Sprite, Sprite];
  private readonly body;
  private readonly head;

  constructor(art: FuryArt, side: Side) {
    this.side = side;
    this.view.label = side === -1 ? 'left cock' : 'right cock';
    this.view.scale.x = side;
    this.legs = [
      drumstick(art, this.view, 'far'),
      drumstick(art, this.view, 'near'),
    ];
    this.body = stuntProp(art, 'halftime', this.view, 9, 129, 'pelvis');
    this.head = stuntProp(art, 'halftime', this.view, 8, 68, 'pucker');
    this.head.anchor.set(0.04, 0.57);
  }

  court(age: number, perch: number, crouch: number) {
    const dir = this.side;
    const phase = age * 15 + 0.53 * dir;
    const pump = Math.sin(phase);
    const flick = Math.sin(phase - 0.52);
    const squat = 15 * crouch;
    this.view.position.set(
      dir * (perch - 64 - 6 * pump + 14 * crouch),
      BEAK + 6 * flick + squat,
    );
    this.body.position.set(69 - 9 * pump - 10 * crouch, 19 - 4 * flick);
    this.body.rotation = 0.23 * flick - 0.13;
    this.head.rotation = -0.17 * pump + 0.29 * crouch;
    let step = -1;
    for (const foot of this.legs) {
      const stepUp = Math.max(0, step * pump);
      foot.position.set(
        67 + step * 13 + 6 * pump,
        RAIL - this.view.y - 39 - 7 * stepUp,
      );
      foot.rotation = 0.22 * step - stepUp * 0.56;
      step = 1;
    }
  }

  leap(age: number, x: number, y: number) {
    const t = ease.smoothstep(age / SMACK);
    const hit = age - SMACK;
    const bend =
      ease.outQuad(hit / 0.06) * (1 - ease.outQuad((hit - 0.06) / 0.23));
    this.view.x += (x - this.view.x) * t;
    this.view.y += (y - this.view.y) * t - 152 * t * (1 - t);
    this.view.scale.set(this.side * (1 - 0.44 * bend), 1 + 0.16 * bend);
    this.body.rotation += -0.4 * t + 0.5 * bend;
    this.head.rotation = 0.13 * t - 0.14 * bend;
    this.legs[0].rotation = -1.6 * t + 0.36 * Math.sin(age * 41);
    this.legs[1].rotation = -0.7 * t - 0.47 * Math.sin(age * 41);
  }

  /** Tuck the hip back under the wing as the bird inverts around its lips. */
  private tuck(foot: Sprite, seat: number, turn: number) {
    const angle = this.body.rotation;
    const x = this.body.x + seat * Math.cos(angle) - 14 * Math.sin(angle);
    const y = this.body.y + seat * Math.sin(angle) + 14 * Math.cos(angle);
    foot.x += turn * (x - foot.x);
    foot.y += turn * (y - foot.y);
  }

  insideOut(age: number) {
    const turn = ease.smoothstep((age - SMACK - 0.045) / 0.18);
    this.view.rotation = this.side * turn * 3.1;
    this.head.rotation += turn * 1.4;
    this.body.rotation -= turn * 0.42;
    this.body.x += turn * 8;
    this.tuck(this.legs[0], -25, turn);
    this.tuck(this.legs[1], -6, turn);
    this.view.y += turn * 31;
  }

  bail(age: number) {
    const t = ease.linear((age - 0.09) / 0.46);
    this.view.rotation = t * this.side * 1.68;
    this.view.x += this.side * (22 * t + 120 * t * t);
    this.view.y += -152 * t * (1 - t) + 176 * t * t;
    this.view.alpha = 1 - ease.inQuad((t - 0.36) * 1.7);
  }
}

function windUp(e: Enemy) {
  return e.actor === 'braces' || e.actor === 'frenchie';
}

type Result = 'courting' | 'heart' | 'post' | 'both missed';

/** Rivals take the same side as the wind-up teeth. Only an awarded kiss can turn them inside out. */
export class Birds {
  readonly view = new Container();
  private readonly pair;
  private readonly post = fencePost();
  private readonly heart: Sprite;
  private readonly start: number;
  private first: Side | 0 = 0;
  private called = 0;
  private result: Result = 'courting';
  private kissed = false;
  private at = 0;

  constructor(art: FuryArt, time: number) {
    this.start = time;
    this.view.label = 'birds for some reason';
    this.view.addChild(this.post);
    this.pair = [new Cockerel(art, -1), new Cockerel(art, 1)];
    for (const cock of this.pair) this.view.addChild(cock.view);
    this.heart = stuntProp(art, 'halftime', this.view, 11, 147, 'lovebirds');
    this.heart.visible = false;
  }

  read(s: FuryState, events: readonly FuryEvent[]) {
    if (this.result !== 'courting') return;
    for (const ev of events) this.call(ev, s.time);
    if (this.result !== 'courting') return;
    const mate = s.enemies.find(windUp);
    if (mate && (mate.kissBy === undefined || mate.kissBy >= s.step)) return;
    this.result = this.first ? 'post' : 'both missed';
    this.at = s.time;
  }

  private call(ev: FuryEvent, time: number) {
    if (
      ev.type === 'kill' &&
      !this.first &&
      (ev.actor === 'braces' || ev.actor === 'frenchie')
    ) {
      this.first = ev.side;
      this.called = time;
    }
    if (ev.type === 'jackpot' && ev.prize === 'kiss') {
      this.result = 'heart';
      this.at = time;
    }
  }

  private heartPose(age: number) {
    const hit = age - SMACK;
    const pop = ease.outBack((hit - 0.065) / 0.19);
    this.heart.visible = pop > 0;
    this.heart.position.set(0, -209 - 14 * pop - 9 * Math.sin(hit * 12));
    this.heart.scale.set((147 / 144) * pop);
    this.heart.rotation = Math.sin(hit * 17) * 0.16;
  }

  private wrongTree(cock: Cockerel, age: number) {
    const dir = cock.side;
    const impact = age - SMACK;
    const flex =
      Math.sin(23 * impact) *
      ease.outQuad(impact / 0.046) *
      (1 - ease.inQuad(impact / 0.52));
    const angle = -dir * 0.24 * flex;
    const x = dir * 58;
    this.post.visible = true;
    this.post.position.set(x, RAIL);
    this.post.scale.y = ease.outBack(age / 0.15);
    this.post.rotation = angle;
    const lip = x + dir * 12 * Math.cos(angle) + 74 * Math.sin(angle);
    const y = RAIL + dir * 12 * Math.sin(angle) - 74 * Math.cos(angle);
    cock.leap(age, lip, y);
    const rise = ease.outCubic(impact / 0.36);
    this.heart.visible = rise > 0;
    this.heart.position.set(lip + dir * 8, y - 22 - 52 * rise);
    this.heart.scale.set(0.3 * rise);
    this.heart.rotation = -dir * (0.56 + 0.19 * flex);
  }

  private resolve(cock: Cockerel, t: number) {
    if (this.result === 'courting') return;
    if (this.result === 'heart') {
      cock.leap(t, 0, -214);
      cock.insideOut(t);
    } else if (this.first !== cock.side) cock.bail(t);
    else this.wrongTree(cock, t);
  }

  /** The beaks land after the last kick. Missing both jaws earns silence. */
  meet(time: number) {
    if (this.kissed || time < this.at + SMACK) return false;
    this.kissed = this.result === 'heart' || this.result === 'post';
    return this.kissed;
  }

  pose(time: number, span: number) {
    const age = time - this.start;
    const t = time - this.at;
    const enter = ease.outBack(age / 0.32);
    const exit =
      this.result === 'courting' ? 0 : ease.inQuad((t - 0.73) / 0.24);
    const perch = Math.min(262, span - 85);
    this.view.y = 108 * (1 - enter) + 132 * exit;
    this.view.alpha = ease.linear(enter * 2) * (1 - exit);
    if (this.result === 'heart') this.heartPose(t);
    for (const cock of this.pair) {
      const waiting =
        this.first === cock.side ? ease.outQuad((time - this.called) / 0.1) : 0;
      cock.court(age, perch, waiting);
      this.resolve(cock, t);
    }
    return exit < 1;
  }
}
