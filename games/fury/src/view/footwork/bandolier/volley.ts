import { Container, Graphics, Point, Sprite, Texture } from 'pixi.js';
import { ease } from '../../../../../../packages/core/src/index';
import type { CommandStrike } from '../../../sim/types/command';
import type { FuryArt } from '../../art';
import { FootworkContact, type ContactGrid } from '../contact';
import type { SlingPose } from './blocking';

function spit() {
  return new Graphics({ label: 'muzzle flash' })
    .poly([
      -13, -9, 14, -15, 7, -42, 48, -17, 38, -29, 102, -1, 48, 15, 62, 29, 15,
      17, 4, 42, 6, 10, -13, 9,
    ])
    .fill(0x8c133a)
    .poly([
      -9, -5, 21, -10, 14, -30, 51, -10, 45, -18, 93, 0, 38, 9, 53, 23, 13, 12,
      10, 21, 9, 6, -9, 6,
    ])
    .fill(0xff802a)
    .poly([-9, -4, 27, -6, 19, -21, 38, -6, 77, 0, 39, 5, 44, 13, 19, 6, -9, 4])
    .fill(0xffed42)
    .poly([-8, -3, 17, -4, 21, -13, 31, -4, 61, 0, 29, 5, 18, 4, -8, 3])
    .fill(0xfffdee);
}

function streak() {
  return new Graphics({ label: 'bullet tracer' })
    .poly([0, -3, 0.57, -6, 0.82, -3, 1, 0, 0.75, 4, 0.26, 6, 0, 2])
    .fill(0xca3746)
    .poly([0, -2, 0.58, -4, 0.83, -2, 1, 0, 0.79, 2, 0.29, 4, 0, 2])
    .fill(0xffcf22)
    .poly([0, -1, 0.56, -2.6, 1, 0, 0.47, 2, 0, 1])
    .fill(0xfffce1);
}

function burst() {
  return new Graphics({ label: 'bullet impact' })
    .poly([
      -48, 10, -21, -8, -39, -39, -6, -26, 6, -65, 19, -27, 53, -47, 37, -15,
      75, -12, 36, 8, 65, 36, 19, 27, 16, 57, -6, 25, -43, 41, -23, 17,
    ])
    .fill(0x430b29)
    .poly([
      -38, 9, -15, -4, -29, -32, -4, -18, 6, -52, 15, -20, 42, -37, 29, -11, 61,
      -10, 26, 5, 52, 29, 14, 19, 12, 42, -3, 18, -33, 33, -13, 11,
    ])
    .fill(0xf02d35)
    .poly([
      -22, 7, -7, 0, -17, -22, 0, -10, 7, -27, 14, -10, 26, -23, 18, -5, 44, -7,
      16, 4, 31, 18, 7, 12, 10, 24, -7, 11, -25, 21, -9, 6,
    ])
    .fill(0xffce38)
    .circle(2, 0, 11)
    .fill(0xffffed);
}

function brass() {
  return new Graphics({ label: 'spent casing' })
    .roundRect(-5, -11, 10, 22, 2)
    .fill(0x471427)
    .rect(-3, -9, 6, 16)
    .fill(0xfba62d)
    .rect(-2, -8, 2, 14)
    .fill(0xffffbd)
    .rect(-5, 7, 10, 2)
    .fill(0xfac035);
}

function drops() {
  const paint = new Graphics();
  for (let i = 0; i < 10; i++) {
    const angle = i * 0.71;
    const radius = 41 + 9 * (i % 4);
    const x = Math.cos(angle) * radius + 21,
      y = Math.sin(angle) * radius;
    paint
      .circle(x, y, 4 + (i % 5))
      .fill(0x620c26)
      .circle(x - 1, y - 1, 3 + (i % 5))
      .fill(0xe72240)
      .circle(x - 2, y - 3, 1 + (i % 3))
      .fill(0xff866e);
  }
  return paint;
}

/** One indexed cartridge. Empty live lanes get gunfire without an invented victim. */
export class GunnerRound {
  readonly fire: number;
  readonly port = new Point();
  readonly target = new FootworkContact();
  private readonly beat: CommandStrike;
  private readonly rank: number;
  private readonly flash = spit();
  private readonly line = streak();
  private readonly impact = burst();
  private readonly spray = drops();
  private readonly sheep: Sprite;
  private readonly victim = new Sprite();
  private readonly shell = brass();
  private direction = 1;
  private drill = false;
  private sampled = false;

  constructor(
    art: FuryArt,
    cast: Container,
    fx: Container,
    beat: CommandStrike,
    index: number,
  ) {
    this.beat = beat;
    this.fire = beat.tick;
    this.rank = index % 3;
    this.sheep = cast.addChild(new Sprite(art.actor('sheep')));
    this.sheep.label = 'practice sheep';
    this.victim.label = 'contact echo';
    this.victim.tint = 0xff6a85;
    for (const image of [this.sheep, this.victim]) image.anchor.set(0.5);
    fx.addChild(
      this.victim,
      this.line,
      this.flash,
      this.impact,
      this.spray,
      this.shell,
    );
  }

  /** Drop references to stop-specific pictures between turns. */
  reset(practice: boolean) {
    this.drill = practice;
    this.target.set(0, 0, 0);
    this.sampled = false;
    this.victim.texture = Texture.EMPTY;
    this.sheep.visible = this.shell.visible = this.victim.visible = false;
    this.line.visible =
      this.flash.visible =
      this.spray.visible =
      this.impact.visible =
        false;
  }

  /** A live strike can arrive before the next interpolated pose. */
  hit(x: number, y: number, tall: number, texture: Texture | undefined) {
    if (this.target.tall) return false;
    this.target.set(x, y, Math.max(1, tall));
    this.victim.texture = texture ?? Texture.EMPTY;
    this.sampled = false;
    return true;
  }

  private lane(p: SlingPose, width: number) {
    const lane = this.drill ? 0.233 + 0.089 * this.rank : 0.53;
    const hop = ease.outQuad((p.tick - this.fire + 20) / 20);
    const rest = this.rank === 1 ? 111 : 49;
    const peak = (this.rank === 1 ? 211 : 159) + (this.beat.side > 0 ? 48 : 0);
    const row = this.drill ? rest + (peak - rest) * hop : peak;
    this.target.x = width * (0.5 + this.direction * lane);
    this.target.y = p.ground - p.unit * row;
  }

  /** Sample each case at the actual ejection tick, including when the first frame missed it. */
  prepare(
    p: SlingPose,
    width: number,
    height: number,
    resized: boolean,
    grid?: ContactGrid,
  ) {
    this.direction = -this.beat.side * p.side;
    if (!this.target.tall) this.lane(p, width);
    else if (this.target.project(width, height, grid) && grid)
      this.sampled = false;
    if (resized) this.sampled = false;
    const age = p.tick - this.fire;
    if (age < 0 || age >= 60 || this.sampled) return false;
    this.sampled = true;
    return true;
  }

  private flock(p: SlingPose, age: number) {
    const launch = this.beat.side < 0 ? 0 : 104;
    const approach = ease.outCubic((p.tick - launch - 4 * this.rank) / 34);
    this.sheep.visible = this.drill && approach > 0 && age < 38;
    if (!this.sheep.visible) return;
    const slide = 1 - approach;
    const jump = 4 * slide * approach;
    const t = ease.linear(age / 38);
    const hop = 4 * t * (1 - t);
    const size = (81 * p.unit) / Math.max(1, this.sheep.texture.height);
    this.sheep.scale.set(-this.direction * size, size);
    this.sheep.position.set(
      this.target.x + this.direction * p.unit * (227 * slide + 156 * t),
      this.target.y + p.unit * (31 * slide - 53 * jump - 115 * hop + 32 * t),
    );
    this.sheep.rotation = this.direction * (8 * t - 0.45 * jump);
    this.sheep.alpha = 1 - ease.smoothstep(5 * t - 4);
  }

  private brass(p: SlingPose, age: number) {
    const shell = this.shell;
    shell.visible = age >= 0 && age < 60;
    if (!shell.visible) return;
    const t = age / 60;
    const v = 2.33 + 0.31 * this.rank;
    const travel =
      0.064 * age * age -
      (3.9 + 0.39 * this.rank) * age * this.direction * p.side;
    const y = this.port.y + travel * p.unit;
    shell.position.set(
      this.port.x - this.direction * p.unit * v * age,
      Math.min(p.ground, y),
    );
    shell.rotation = this.direction * (age * 0.23 + this.rank);
    shell.alpha = 1 - ease.smoothstep(5 * t - 4);
    shell.scale.set(1.31 * p.unit);
  }

  private tracer(p: SlingPose, muzzle: Point, age: number) {
    this.flash.visible = age >= 0 && age < 9;
    this.line.visible = age >= 0 && age < 7;
    if (!this.flash.visible) return;
    const dx = this.target.x - muzzle.x,
      dy = this.target.y - muzzle.y;
    this.flash.position.copyFrom(muzzle);
    this.line.position.copyFrom(muzzle);
    this.flash.rotation = this.line.rotation = Math.atan2(dy, dx);
    const span = Math.hypot(dx, dy);
    this.flash.scale.set(Math.min(p.unit, span / 94), p.unit);
    this.line.scale.set(span, p.unit);
    this.flash.alpha = 1 - ease.smoothstep((age - 2) / 7);
    this.line.alpha = 1 - ease.smoothstep(age / 7);
  }

  private contact(p: SlingPose, age: number) {
    const caught = (this.drill || this.target.tall > 0) && age >= 0;
    const { impact, spray, victim, target, direction } = this;
    impact.visible = caught && age < 14;
    spray.visible = caught && age < 32;
    victim.visible = caught && age < 10 && victim.texture !== Texture.EMPTY;
    if (!spray.visible) return;
    const size = this.drill
      ? p.unit
      : Math.min(1.48 * p.unit, Math.max(0.65 * p.unit, target.tall / 88));
    const travel = ease.outCubic(age / 33);
    impact.position.copyFrom(target);
    impact.rotation = direction * (0.24 * this.rank + age * 0.035);
    impact.scale.set(direction * size, size);
    impact.alpha = 1 - ease.smoothstep((age - 3) / 11);
    spray.position.set(
      target.x + direction * size * 41 * travel,
      target.y + size * age * (0.12 * age - 2.3),
    );
    const radius = size * (0.48 + 1.28 * travel);
    spray.scale.set(direction * radius, radius);
    spray.alpha = 1 - ease.smoothstep((age - 14) / 18);
    if (!victim.visible) return;
    victim.position.copyFrom(target);
    const zoom = target.tall / Math.max(1, victim.texture.height);
    victim.scale.set(-direction * zoom, zoom);
    victim.alpha = 0.56 * (1 - ease.smoothstep(age / 10));
  }

  /** All effects run off the same event, independently of the number of displayed frames. */
  draw(p: SlingPose, muzzle: Point) {
    const age = p.tick - this.fire;
    this.flock(p, age);
    this.brass(p, age);
    this.tracer(p, muzzle, age);
    this.contact(p, age);
  }
}
