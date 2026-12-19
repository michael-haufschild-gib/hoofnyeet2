import { Container, Graphics } from 'pixi.js';
import { ease } from '../../../../../packages/core/src/index';
import { FORECAST } from '../../sim/types/special';
import type { FuryArt } from '../art';

/** A single strip of hot glass, measured from the centre of the lens to its target. */
export class WeatherBeam {
  readonly view = new Container({ label: 'ray' });
  private readonly core = new Graphics()
    .poly([0, -3, 93, -11, 100, -8, 100, 8, 93, 11, 0, 3])
    .fill(0x470e39)
    .poly([0, -2, 100, -9, 100, 9, 0, 2])
    .fill(0xfb2150)
    .poly([0, -1, 99, -6, 100, 6, 0, 1])
    .fill(0xff802b)
    .poly([0, -0.8, 100, -3.8, 100, 3.8, 0, 0.8])
    .fill(0xfffcca);
  private readonly pulse = new Graphics()
    .ellipse(0, 0, 5, 13)
    .stroke({ width: 3, color: 0xff536c })
    .ellipse(-1, 0, 4, 10)
    .stroke({ width: 2, color: 0xffffb1 });
  private readonly arc = new Graphics()
    .moveTo(0, 0)
    .bezierCurveTo(18, -18, 43, 13, 66, 0)
    .quadraticCurveTo(84, -14, 100, 0)
    .stroke({ width: 2.2, color: 0xffe373 });

  constructor(layer: Container) {
    this.core.label = 'core';
    this.pulse.label = 'charge';
    this.view.addChild(this.core, this.arc, this.pulse);
    layer.addChild(this.view);
  }

  /** The leading tip stays on the target even through the kick recoil. @hot */
  aim(t: number, x: number, y: number, width: number, length: number) {
    const ray = this.view;
    const dx = x - ray.x;
    const dy = y - ray.y;
    const axis = Math.hypot(dx, dy) * length;
    const phase = t * 5.7;
    const train = phase - Math.floor(phase);
    ray.visible = width > 0 && length > 0;
    ray.rotation = Math.atan2(dy, dx);
    this.core.scale.set(axis / 100, width);
    this.arc.x = 0;
    this.arc.rotation = 0;
    this.arc.scale.set(axis / 100, width * Math.sin(39 * t));
    this.pulse.visible = width > 0.25;
    this.pulse.position.set(axis * train, 0);
    this.pulse.scale.set(0.47 + train * 0.72, width * (0.82 + train * 0.53));
  }

  /** Borrow the filament above the crowd, leaving the primary beam on its moving scorch mark. @hot */
  fork(x: number, y: number) {
    const { view, arc } = this;
    const end = 100 * this.core.scale.x;
    const sin = Math.sin(view.rotation);
    const dy = y - view.y;
    if (dy >= sin * end - 96) return;
    const cos = Math.cos(view.rotation);
    const dx = x - view.x;
    const along = dx * cos + dy * sin;
    const across = dy * cos - dx * sin;
    if (across >= -24) return;
    arc.x = 0.43 * end;
    arc.rotation = Math.atan2(across, along - arc.x);
    arc.scale.set(Math.hypot(along - arc.x, across) / 100, -2.3);
  }
}

function crater() {
  return new Graphics()
    .ellipse(0, 0, 52, 10)
    .fill(0x450d25)
    .ellipse(0, 0, 46, 8)
    .fill(0xff3b3b)
    .ellipse(0, -1, 39, 5)
    .fill(0xfff17c)
    .ellipse(0, 1, 55, 12)
    .stroke({ width: 2, color: 0xffc53d });
}

function flame() {
  return new Graphics()
    .poly([
      -23, 34, -48, 6, -24, 13, -35, -21, -14, -12, -16, -51, 0, -22, 20, -44,
      15, -15, 46, -23, 26, 0, 43, 2, 20, 34,
    ])
    .fill(0xff442a)
    .stroke({ color: 0x731435, width: 2 })
    .poly([
      -19, 34, -35, 15, -17, 19, -22, -5, -7, 5, -11, -27, -1, -11, 12, -27, 9,
      -5, 29, -12, 17, 10, 28, 12, 14, 34,
    ])
    .fill(0xffb326)
    .poly([
      -11, 34, -25, 18, -9, 23, -13, 6, -1, 16, 5, -9, 9, 14, 22, 8, 10, 34,
    ])
    .fill(0xfffee1);
}

/** The firing direction is mirrored by Encore. This lane owns only its own kick accents. */
export class ScorchedEarth {
  readonly ray: WeatherBeam;
  private readonly foot = new Container({ label: 'scorch' });
  private readonly ground = crater();
  private readonly jet = flame();
  private readonly sparks: Graphics[] = [];

  constructor(_art: FuryArt, layer: Container) {
    this.ray = new WeatherBeam(layer);
    this.jet.pivot.set(0, 34);
    this.foot.addChild(this.ground, this.jet);
    layer.addChild(this.foot);
    for (let i = 0; i < 5; i++) {
      const chip = new Graphics()
        .poly([0, 0, -4, -3, -2, -18, 3, -9, 3, -2])
        .fill(0xfd5b32)
        .poly([0, 0, -2, -3, -2, -12, 2, -4])
        .fill(0xfffd99);
      this.foot.addChild(chip);
      this.sparks.push(chip);
    }
  }

  private scatter(t: number, heat: number, snap: number) {
    for (let i = 0; i < this.sparks.length; i++) {
      const spark = this.sparks[i];
      if (!spark) continue;
      const time = t * 4.15 + i * 0.2;
      const p = time - Math.floor(time);
      const side = i % 2 === 0 ? 1 : -1;
      const y = 4 * p * (1 - p);
      spark.position.set(
        side * (7 + p * (45 + 7 * i)),
        -9 - y * (42 + 6 * i + 17 * snap),
      );
      spark.rotation = side * (0.4 + 1.71 * p);
      spark.scale.set((0.65 + snap * 0.42) * heat, y * heat);
    }
  }

  /** Follow the projected leading edge even when it starts on top of a low target. @hot */
  pose(t: number, x: number, rise: number, tap: number, span: number) {
    const live = ease.outQuad((t - FORECAST.fire) / 0.044);
    const answer = ease.outQuad((t - FORECAST.split) / 0.039);
    const recoil = answer * (1 - ease.smoothstep((t - 0.59) / 0.16));
    // The sight already protects both heels. A close hit heats only
    // that lane while the hen is still winding up for the big sweep.
    const burn =
      Math.max(0.73 * tap, live) * (1 - ease.smoothstep((t - 0.91) / 0.09));
    const snap = 0.64 * tap + recoil;
    const aim = ease.linear((t - FORECAST.peck) / 0.11);
    const width =
      (0.12 + 0.077 * aim + burn * (0.76 + 0.58 * snap)) *
      (1 - ease.smoothstep((t - 0.94) / 0.06));
    this.ray.aim(t, x, -34 - rise, width, 1);
    this.foot.position.set(x, -rise);
    this.foot.alpha = Math.min(1, (1 - t) * 15);
    const across = Math.min(
      (span - x - 2) / 56,
      0.56 + 0.44 * burn + 0.16 * snap,
    );
    this.ground.scale.set(across, 0.72 + 0.43 * burn);
    this.jet.visible = burn > 0;
    this.jet.rotation = 0.09 * Math.sin(43 * t);
    this.jet.scale.set(
      across * (0.93 + 0.16 * snap),
      0.68 + 0.46 * burn + 0.34 * snap,
    );
    this.jet.alpha = burn;
    this.scatter(t, burn, snap);
  }
}
