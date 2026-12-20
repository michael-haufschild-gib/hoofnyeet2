import { Container, Graphics } from 'pixi.js';
import { ease } from '../../../../../packages/core/src/index';
import { DEMOLITION_DISPLAY } from '../../sim/demolition';
import { STEP } from '../../sim/tuning';
import type { Layout } from '../stage';

const INK = 0x2a1029;
const GOLD = 0xffc128;
const LEMON = 0xfff6ad;
const SECOND = Math.round(1 / STEP);
const FANFARE = DEMOLITION_DISPLAY - SECOND;

// The workshop retires all copies together, so they can share one drawing.
function prints(layer: Container, drawing: Graphics, count: number) {
  const { label, context } = drawing;
  context.batchMode = 'batch';
  return Array.from({ length: count }, (_, i) =>
    layer.addChild(i ? new Graphics({ context, label }) : drawing),
  );
}

function detonation() {
  const teeth = [
    -298, -24, -128, -46, -228, -161, -83, -98, -105, -177, -34, -124, 15, -224,
    47, -103, 123, -171, 101, -91, 267, -138, 123, -33, 301, 6, 139, 26, 191,
    71, 83, 42, 67, 79, 10, 51, -68, 88, -74, 47, -217, 69, -135, 16,
  ];
  const core = new Graphics({ label: 'detonation' });
  core.context.batchMode = 'batch';
  return core
    .poly(teeth)
    .fill(INK)
    .scaleTransform(0.91)
    .poly(teeth)
    .fill(0xdf2a30)
    .scaleTransform(0.84)
    .poly(teeth)
    .fill(0xff7826)
    .scaleTransform(0.82)
    .poly(teeth)
    .fill(GOLD)
    .rotateTransform(0.14)
    .scaleTransform(0.72)
    .poly(teeth)
    .fill(LEMON);
}

function fireCloud() {
  return new Graphics({ label: 'fire cloud' })
    .moveTo(-40, -16)
    .bezierCurveTo(-41, -52, 7, -65, 22, -37)
    .bezierCurveTo(53, -46, 69, -9, 44, 9)
    .bezierCurveTo(53, 37, 19, 55, -1, 35)
    .bezierCurveTo(-18, 54, -47, 36, -39, 17)
    .bezierCurveTo(-58, 13, -63, -12, -40, -16)
    .fill(0x92233c)
    .stroke({ color: INK, width: 6 })
    .moveTo(-36, -6)
    .bezierCurveTo(-38, -48, 6, -58, 17, -28)
    .bezierCurveTo(49, -48, 62, -4, 31, 2)
    .bezierCurveTo(36, 34, 6, 37, -1, 14)
    .bezierCurveTo(-22, 39, -59, 9, -36, -6)
    .fill(0xff6323)
    .moveTo(-27, -5)
    .bezierCurveTo(-32, -46, 22, -46, 11, -12)
    .bezierCurveTo(8, -25, -13, -27, -11, -9)
    .bezierCurveTo(-4, 4, 25, -12, 17, 15)
    .bezierCurveTo(3, 1, -19, 20, -27, -5)
    .fill(GOLD)
    .ellipse(29, -19, 10, 6)
    .fill(LEMON);
}

function streamers(layer: Container) {
  const curl = new Graphics({ label: 'paper curl' })
    .poly([-11, -28, 3, -28, 10, -13, -1, 7, 7, 26, -6, 25, -14, 5, -4, -13])
    .fill(0xffffff)
    .stroke({ color: 0x4b374d, width: 2.5 })
    .poly([-4, -13, 10, -13, -1, 7, -14, 5])
    .fill(0x9c8294);
  const flake = new Graphics({ label: 'party paper' })
    .poly([-8, -11, 9, -6, 5, 12, -10, 6])
    .fill(0xffffff)
    .stroke({ color: 0x644165, width: 2 })
    .poly([-8, -11, 9, -6, 4, -3, -9, -6])
    .fill(0xccaae0);
  const colors = [0xffce38, 0xff6064, 0x65f6ee, 0xfff5bd, 0xff84b2];
  const bits = [...prints(layer, curl, 12), ...prints(layer, flake, 24)];
  for (const [i, piece] of bits.entries())
    piece.tint = colors[i % colors.length] ?? GOLD;
  return bits;
}

function cannon() {
  return new Graphics({ label: 'confetti cannon' })
    .roundRect(-71, -17, 60, 34, 14)
    .fill(0xb82940)
    .stroke({ color: INK, width: 5 })
    .poly([-60, -16, -43, -16, -55, 13, -66, 9])
    .fill(LEMON)
    .poly([-32, -16, -17, -16, -27, 14, -44, 14])
    .fill(LEMON)
    .roundRect(-61, 3, 45, 13, 6)
    .fill({ color: INK, alpha: 0.35 })
    .roundRect(-56, -11, 39, 4, 2)
    .fill(0xffefe3)
    .roundRect(-21, -23, 22, 46, 6)
    .fill(GOLD)
    .stroke({ color: INK, width: 4 })
    .roundRect(-17, -18, 13, 8, 3)
    .fill(LEMON)
    .ellipse(0, 0, 8, 22)
    .fill(INK)
    .stroke({ color: INK, width: 4 })
    .ellipse(0, 0, 8, 20)
    .stroke({ color: GOLD, width: 3 });
}

function comets(layer: Container) {
  const trail = new Graphics({ label: 'comet tail' })
    .poly([-94, 0, -14, -9, 2, 0, -13, 9])
    .fill(INK)
    .poly([-73, 0, -13, -6, 1, 0, -13, 6])
    .fill(0xff542d)
    .poly([-49, 0, -7, -4, 0, 0, -7, 4])
    .fill(LEMON);
  const star = new Graphics({ label: 'comet star' })
    .star(0, 0, 5, 22, 11)
    .fill(GOLD)
    .stroke({ color: INK, width: 3, join: 'round' })
    .poly([-20, -6, -6, -8, 0, -21, 0, -1, -10, 13, -6, 1])
    .poly([0, -1, 13, -3, 5, 2])
    .fill(LEMON)
    .poly([-1, 8, 0, -1, 7, 1, 11, 15])
    .fill(0xef6631);
  const tails = prints(layer, trail, 16);
  return prints(layer, star, 16).map((head, i) => {
    const fan = Math.floor(i / 2) / 7;
    return {
      head,
      trail: tails[i],
      side: i % 2 ? 1 : -1,
      fan,
      impact: { reach: 0.16 + 0.75 * fan, peak: 0.85 - 0.58 * fan },
      salvo: {
        reach: 0.065 - fan * fan * 0.69,
        peak: 0.85 + 0.11 * Math.sin(i * 2.09),
      },
    };
  });
}

/** The foreground of a successful wreck, below the victory lettering. */
export class ScrapFireworks {
  readonly view = new Container({ label: 'yard fireworks', visible: false });
  private readonly clouds = prints(this.view, fireCloud(), 8);
  private readonly core = this.view.addChild(detonation());
  private readonly paper = streamers(this.view);
  private readonly guns = prints(this.view, cannon(), 2);
  private readonly shots = comets(this.view);
  private half = 0;
  private rise = 0;
  private unit = 0;
  private muzzleX = 0;
  private muzzleY = 0;
  private clear = 1;

  private blast(tick: number) {
    const core = this.core;
    core.visible = tick < 38;
    if (core.visible) {
      const kick = 0.33 + 0.62 * ease.outCubic(tick / 14);
      core.scale.set((kick * this.half) / 300, kick * this.unit);
      core.y = -47 * this.unit * ease.outQuad(tick / 35);
      core.alpha = ease.smoothstep((38 - tick) / 21);
    }
    // Split the column around the engine's 39-tick apex.
    for (let i = 0; i < this.clouds.length; i++) {
      const puff = this.clouds[i];
      if (!puff) continue;
      const pair = Math.floor(i / 2);
      const side = i % 2 ? 1 : -1;
      const age = tick - ((i * 3) % 7);
      puff.visible = age > 0 && age < 90;
      if (!puff.visible) continue;
      const fling = ease.outCubic(age / 51);
      const drift = age / 90;
      const x = 0.74 - 0.157 * pair + 0.07 * drift;
      const y = 0.1 + 0.16 * pair + side * 0.035;
      puff.position.set(
        side * x * fling * this.half,
        -this.rise * (y * fling + 0.19 * drift),
      );
      const size = this.unit * (1.21 - 0.33 * drift) * ease.outQuad(age / 25);
      puff.scale.set(side * size, size);
      puff.rotation = side * (i * 0.31 + 1.62 * drift);
      puff.alpha = ease.smoothstep((90 - age) / 47);
    }
  }

  // The same paper goes up fast in the blast and flutters back under drag.
  // Foreshortening stops short of edge-on to avoid a strobe at low cadence.
  private scatter(tick: number) {
    for (let i = 0; i < this.paper.length; i++) {
      const strip = this.paper[i];
      if (!strip) continue;
      const age = tick - ((i * 7) % 19);
      const left = DEMOLITION_DISPLAY - tick - ((i * 43) % 177);
      strip.visible = age > 0 && left > 0;
      if (!strip.visible) continue;
      const side = i % 2 ? 1 : -1;
      const peak = 96 + ((i * 29) % 52);
      const up = ease.outQuad(age / peak);
      const fall = ease.inQuad((age - peak) / (age + left - peak));
      const spin = age * (0.031 + (i % 4) * 0.005) + i * 2.3;
      const drift = Math.sin(spin);
      const x = 0.32 + ((i * 17) % 57) / 100 + 0.065 * drift;
      const y = (0.65 + ((i * 31) % 30) / 100) * up - fall * 0.29;
      strip.x = side * x * this.half * ease.outCubic(age / 126);
      strip.y = -y * this.rise + drift * 6 * this.unit;
      strip.rotation = side * (i * 1.5 + 2.8 * up + 0.83 * drift + 2.1 * fall);
      strip.scale.set(this.unit * (0.76 + 0.24 * Math.cos(spin)), this.unit);
      strip.alpha = ease.linear(age / 9) * ease.smoothstep(left / 55);
    }
  }

  private volley(tick: number) {
    const ready =
      ease.outCubic((tick + 24) / 24) * ease.smoothstep((64 - tick) / 23);
    const kick = ease.linear(tick / 19);
    const recoil = 4 * kick * (1 - kick);
    const offset = this.unit * (56 * (1 - ready) + 13 * recoil);
    for (let index = 0; index < this.guns.length; index++) {
      const gun = this.guns[index];
      if (!gun) continue;
      const side = index ? 1 : -1;
      gun.visible = ready > 0;
      if (!gun.visible) continue;
      gun.x = side * (this.muzzleX * this.half + offset);
      gun.y = -this.muzzleY * this.rise + offset * 0.21;
      gun.scale.set(-side * this.unit * 0.8, this.unit * 0.8);
      gun.rotation = side * (0.79 - 0.18 * recoil);
      gun.alpha = ready;
    }
  }

  // Outer shells clear the wings. The inward fan fills the gap above the wreck.
  private arcHeight(peak: number, fan: number, late: boolean) {
    return late && fan > 0.4 ? peak * this.clear : peak;
  }

  // Tails follow the tangent of the arc and shorten as the shells lose speed at the top.
  private shower(tick: number) {
    const late = tick >= FANFARE;
    const t = late ? (tick - FANFARE) / SECOND : tick / 100;
    const fade = ease.smoothstep((1 - t) * 5);
    const size = this.unit * (0.3 + 0.7 * ease.outQuad(t * 7));
    const flight = ease.outQuad(t);
    const vault = 4 * t * (1 - t);
    const start = late ? this.muzzleX : 0;
    const height = late ? this.muzzleY : 0;
    for (const shot of this.shots) {
      const { head, trail, side, fan } = shot;
      if (!trail) continue;
      head.visible = trail.visible = t < 1;
      if (!head.visible) continue;
      const path = late ? shot.salvo : shot.impact;
      const lift = this.arcHeight(path.peak, fan, late) - height;
      head.x = side * this.half * (start + path.reach * flight);
      head.y = -this.rise * (height + lift * vault);
      head.rotation = side * (fan * 6 - 5.2 * t);
      head.scale.set(size * (0.74 + 0.46 * fan));
      head.alpha = fade;
      trail.position.copyFrom(head.position);
      const vx = side * this.half * path.reach * (1 - t);
      const vy = -2 * this.rise * lift * (1 - 2 * t);
      trail.rotation = Math.atan2(vy, vx);
      const length = Math.min(this.unit, Math.hypot(vx, vy) * 0.0038);
      trail.scale.set(length * ease.linear(t * 8), size);
      trail.alpha = fade;
    }
  }

  /** Seek by whole ticks since the final hoof, including across a turn or dropped frame. @hot */
  draw(
    layout: Layout,
    room: Container,
    age: number,
    reduced: boolean,
    ribbonBottom: number,
  ) {
    this.view.visible = age >= 0 && age < DEMOLITION_DISPLAY;
    if (!this.view.visible) return;
    const { safe, width, ui } = layout;
    this.view.position.set(room.x, room.y - 65 * room.scale.y);
    this.half = (width - safe.left - safe.right) / 2;
    this.rise = Math.max(1, this.view.y - safe.top - 24 * ui);
    this.unit = Math.min(this.half / 320, this.rise / 254, room.scale.y * 1.18);
    this.clear = layout.portrait
      ? ease.linear((this.view.y - ribbonBottom - 11 * this.unit) / this.rise)
      : 1;
    this.muzzleX = layout.portrait ? 0.87 : 0.89;
    this.muzzleY = layout.portrait ? 0.35 * this.clear : 0.46;
    const tick = reduced ? FANFARE + 48 : age;
    this.blast(tick);
    this.scatter(tick);
    this.volley(tick - FANFARE);
    this.shower(tick);
  }
}
