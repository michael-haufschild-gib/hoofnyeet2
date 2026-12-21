import { Container, Graphics } from 'pixi.js';
import { ease } from '../../../../../../packages/core/src/index';
import type { FuryArt } from '../../art';
import { filmProp, type TapeFrame } from './projection';

function note() {
  return new Graphics({ label: 'banknote' })
    .roundRect(-29, -14, 58, 28, 3)
    .fill(0x24192f)
    .rect(-27, -12, 54, 24)
    .fill(0xa3ff7d)
    .rect(-23, -9, 46, 18)
    .fill(0x148b53)
    .circle(0, 0, 9)
    .fill(0xc7ff8f)
    .rect(-1, -6, 3, 12)
    .fill(0x09623c)
    .circle(-17, 0, 3)
    .circle(17, 0, 3)
    .fill(0xa3ff7d);
}

function lid() {
  return new Graphics({ label: 'oil drum lid' })
    .ellipse(0, 0, 37, 15)
    .fill(0x321533)
    .ellipse(0, -2, 34, 13)
    .fill(0xfe283d)
    .ellipse(0, -3, 30, 10)
    .fill(0x840828)
    .ellipse(-17, -4, 7, 4)
    .fill(0x472843)
    .ellipse(-16, -5, 4, 2)
    .fill(0xffab52);
}

const BARREL_BEND = [0, 0.142, 0.218];

class Drum {
  private readonly wire = new Graphics({ label: 'barrel hoist' })
    .rect(-4, -1, 8, 1)
    .fill(0x23152c)
    .rect(-1, -1, 3, 1)
    .fill(0xe69837);
  private readonly clasp = new Graphics({ label: 'safety pin' })
    .poly([-25, 0, -25, -10, -7, -14, -7, -23, 7, -23, 7, -14, 25, -10, 25, 0])
    .fill(0x301831)
    .rect(-21, -8, 42, 5)
    .fill(0xfc972b)
    .circle(0, -14, 5)
    .fill(0xffcf44);
  private readonly drum;
  private readonly flash;
  private readonly cap;
  private readonly lobe;

  constructor(art: FuryArt, stage: Container, fire: Container) {
    stage.addChild(this.wire, this.clasp);
    this.drum = filmProp(art, stage, 3, 'explosive drum');
    this.flash = filmProp(art, fire, 5, 'barrel blast');
    this.lobe = filmProp(art, fire, 5, 'secondary plume');
    this.cap = fire.addChild(lid());
  }

  arc(p: TapeFrame, i: number, next: TapeFrame['a'], prev: TapeFrame['a']) {
    const { u, side, tick: t, w } = p;
    const x =
      p.cx - side * w * (0.28 + 0.044 * i + 0.51 * (1 - ease.outCubic(t / 29)));
    const hang = i === 0 ? 0 : 19 + (81 + 37 * i) * p.headroom;
    const y = Math.max(87 * u, p.ground - u * (59 + i * 99 + hang));
    const start = i === 0 ? 0 : prev.tick;
    const f = ease.smoothstep((t - start) / (next.tick - start));
    const h = 4 * f * (1 - f);
    const origin = i === 0 ? p.cx + side * w * 0.67 : x;
    const rise = i === 0 ? 159 + 114 * p.headroom : i === 1 ? 95 : 39;
    const retract = ease.inQuad((t - start) / 13);
    const hook = y - u * (58 + i * 6) - p.h * retract;
    this.wire.visible = this.clasp.visible = i > 0 && retract < 1;
    this.clasp.position.set(x, hook);
    this.clasp.scale.set(u);
    this.wire.position.set(x, hook - 13 * u);
    this.wire.scale.set(u, hook);
    const bend = BARREL_BEND[i] ?? 0;
    const age = t - next.tick;
    const dud = next.struck ? 0 : ease.linear((age - 4) / 29);
    this.drum.position.set(
      origin + (next.x - origin) * f + side * w * (bend * h - 0.49 * dud),
      y + (next.y - y) * f - u * rise * h + u * dud * (291 * dud - 201),
    );
    this.drum.rotation =
      side * Math.PI * (f * (i === 2 ? -3.82 : 2.15) - dud * 2);
    this.crumple(u * (0.426 + i * 0.045 + h * 0.16), age, dud, next.struck);
  }

  private crumple(scale: number, age: number, dud: number, hit: boolean) {
    this.drum.visible = hit ? age < 9 : dud < 1;
    const impact = ease.linear(age / 6) * (1 - dud);
    this.drum.scale.set(
      scale * (1 + 0.27 * impact),
      scale * (1 - 0.48 * impact),
    );
    this.drum.alpha =
      1 - ease.smoothstep(hit ? (age - 3) / 6 : (dud - 0.64) / 0.36);
  }

  explode(p: TapeFrame, spot: TapeFrame['a'], i: number) {
    const age = p.tick - spot.tick;
    const { u, side } = p;
    this.flash.visible = spot.struck && age < 54;
    this.lobe.visible = spot.struck && age >= 6 && age < 56;
    this.cap.visible = spot.struck && age < 59;
    if (!this.cap.visible) return;
    const wind = ease.outCubic(age / 31);
    const lift = ease.outCubic((age - 6) / 22);
    const size = u * (0.3 + (0.53 + i * 0.211) * wind) * (1 - p.narrow * 0.21);
    const x = spot.x - side * u * 40 * p.narrow * wind;
    this.flash.position.set(x, spot.y - 48 * u * wind);
    this.flash.rotation = side * (0.18 * wind - 0.093 * i);
    this.flash.scale.set(size);
    this.flash.alpha = 1 - ease.smoothstep((age - 19) / 35);
    this.lobe.position.set(
      x + side * 66 * u * lift * (1 - p.narrow),
      spot.y - u * (33 + 118 * lift),
    );
    this.lobe.scale.set(-size * 0.75 * lift, size * 0.75 * lift);
    this.lobe.rotation = side * (1 - lift) * 0.53;
    this.lobe.alpha = 1 - ease.smoothstep((age - 22) / 34);
    this.cap.position.set(
      spot.x + side * u * (i + 2) * age,
      spot.y + u * age * (0.132 * age - 7.87),
    );
    this.cap.scale.set(u);
    this.cap.rotation = side * age * 0.162;
    this.cap.alpha = 1 - ease.smoothstep((age - 44) / 15);
  }
}

/** Each new detonation topples the next drum until the last one falls back on the salesman. */
export class ExplodingBarrels {
  readonly view = new Container({ label: 'Exploding Barrels', visible: false });
  private readonly seller;
  private readonly drums;
  private readonly money;

  constructor(art: FuryArt) {
    this.seller = filmProp(art, this.view, 4, 'barrel seller', 141, 198);
    const stack = this.view.addChild(new Container());
    const flame = this.view.addChild(new Container());
    this.drums = Array.from({ length: 3 }, () => new Drum(art, stack, flame));
    this.money = Array.from({ length: 12 }, () => this.view.addChild(note()));
  }

  private hustle(p: TapeFrame) {
    const { u, tick: t, c, side, w } = p;
    const s = this.seller;
    const entry = ease.outCubic(t / 25);
    const fright = ease.outCubic((t - p.a.tick) / 21);
    const duck = ease.smoothstep((t - p.b.tick) / 17);
    const leap = ease.smoothstep((t - p.b.tick - 5) / 47);
    const arc = 4 * leap * (1 - leap);
    const crush = ease.smoothstep((t - c.tick + 16) / 16);
    const flight = ease.linear((t - c.tick - 3) / 52);
    const tilt = 0.12 * Math.sin(t * 0.126) * (1 - duck);
    s.rotation =
      side * (tilt + 0.37 * fright - 0.63 * duck + 0.6 * crush - 8.46 * flight);
    const size = u * (0.79 - p.narrow * 0.067);
    const squash = crush * (1 - ease.outCubic(flight * 4));
    s.scale.set(-side * size * (1 + 0.24 * squash), size * (1 - 0.37 * squash));
    s.rotation += side * Math.PI * 2 * leap;
    const start =
      p.cx + side * w * (0.27 + 0.48 * (1 - entry) + 0.034 * fright);
    const x = start + (c.x - start) * leap;
    const base =
      p.ground -
      u * (69 + (185 + p.headroom * 126) * arc + 36 * fright - 21 * duck);
    const lift = c.struck ? 1180 : 313;
    s.position.set(
      x + side * w * ease.inQuad(flight) * 1.18,
      base + (c.y - base) * crush - u * lift * flight * (1 - flight),
    );
    s.tint = c.struck ? 0x995140 : 0xffffff;
    s.visible = flight < 1;
  }

  private pay(p: TapeFrame) {
    const { u, side, c } = p;
    const age = p.tick - c.tick;
    for (let i = 0; i < this.money.length; i++) {
      const bill = this.money[i];
      if (!bill) continue;
      const f = ease.linear((age - (i % 4)) / 56);
      bill.visible = c.struck && f > 0 && f < 1;
      if (!bill.visible) continue;
      const x = ease.outQuad(f) * (i * 30 - 90) + 24 * Math.sin(f * 8 + i);
      const y = ((i % 5) * 117 + 691) * f * (1 - f);
      bill.position.set(c.x + side * u * x, c.y + u * (132 * f * f - y));
      bill.scale.set(u * (0.75 + 0.16 * (i % 3)));
      bill.rotation = side * (i + 0.3 * Math.sin(f * 5) + f * (i % 2 ? 4 : -6));
      bill.alpha = 1 - ease.smoothstep((f - 0.81) / 0.19);
    }
  }

  /** The seller keeps grinning until the third hit sends his whole till skyward. */
  draw(p: TapeFrame) {
    this.hustle(p);
    for (let i = 0; i < 3; i++) {
      const keg = this.drums[i],
        at = p.takes[i];
      if (!keg || !at) continue;
      keg.arc(p, i, at, p.takes[i - 1] ?? p.a);
      keg.explode(p, at, i);
    }
    this.pay(p);
  }
}
