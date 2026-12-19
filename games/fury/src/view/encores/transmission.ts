import { Container, Graphics } from 'pixi.js';
import { ease } from '../../../../../packages/core/src/index';
import { specialReach } from '../../sim/combat/special';
import { FORECAST } from '../../sim/types/special';
import type { FuryArt } from '../art';
import { FaultLine } from './fault-line';

function collar(gold: boolean) {
  const rim = gold ? 0xffc12e : 0x63f5ff;
  const edge = [
    0, -16, 3, -14, 5, -9, 6, 0, 5, 9, 3, 14, 0, 16, -3, 14, -5, 9, -6, 0, -5,
    -9, -3, -14,
  ];
  return new Graphics()
    .poly([-57, -6, -5, -17, 0, -16, -7, -10, -28, -9])
    .fill(rim)
    .poly([-39, 9, -8, 11, 0, 17, -11, 16])
    .fill(rim)
    .poly(edge)
    .stroke({ width: 4, color: 0x24316d })
    .poly(edge)
    .stroke({ width: 2.6, color: rim })
    .poly([0, -14, 3, -10, 5, -3, 5, 4, 3, 11, 0, 14, 2, 6, 2, -6])
    .fill(0xfffdda);
}

/** The tail can only occupy glass the charge has already crossed. @hot */
function slide(ring: Graphics, p: number, axis: number, heat: number) {
  const x = axis * p;
  const sweep = 4 * p * (1 - p);
  ring.x = x;
  ring.scale.set(Math.min(x / 57, (axis - x) / 9, 1), sweep * heat);
}

/** A blue discharge fans into a white-hot core and a gold plasma sheath. */
export class WeatherBeam {
  readonly view = new Container({ label: 'ray' });
  private readonly core = new Graphics()
    .poly([0, -6, 79, -13, 93, -19, 100, -16, 100, 16, 95, 19, 72, 12, 0, 6])
    .fill({ color: 0xff6b17, alpha: 0.28 })
    .poly([0, -4, 83, -10, 94, -15, 100, -11, 100, 11, 92, 15, 81, 10, 0, 4])
    .fill(0x40205a)
    .poly([0, -3, 80, -9, 96, -12, 100, -10, 100, 10, 91, 12, 78, 9, 0, 3])
    .fill(0xff5429)
    .poly([0, -3, 32, -6, 60, -7, 82, -7, 72, 6, 49, 7, 0, 3])
    .fill(0x1aa5ff)
    .poly([0, -2, 27, -4, 72, -6, 82, -3, 61, 5, 31, 5, 0, 2])
    .fill(0x66fbff)
    .poly([21, 0, 73, -5, 89, -9, 86, -6, 100, -8, 100, 8, 79, 6, 82, 9, 65, 4])
    .fill(0xffca38)
    .poly([0, -1, 63, -3, 91, -5, 100, -4, 100, 4, 79, 4, 0, 1])
    .fill(0xffffef);
  private readonly charge = new Container({ label: 'charge' });
  private readonly collar = collar(false);
  private readonly wake = collar(true);
  private readonly arc = new Graphics()
    .moveTo(0, 0)
    .lineTo(18, -9)
    .lineTo(34, -6)
    .lineTo(49, -16)
    .lineTo(48, -11)
    .lineTo(72, -14)
    .lineTo(84, -6)
    .lineTo(91, -11)
    .lineTo(100, 0)
    .stroke({ width: 2.2, color: 0x9bfaff });

  constructor(layer: Container) {
    this.core.label = 'core';
    this.arc.label = 'filament';
    this.collar.label = 'collar';
    this.wake.label = 'wake';
    this.charge.addChild(this.collar, this.wake);
    this.view.addChild(this.core, this.arc, this.charge);
    layer.addChild(this.view);
  }

  /** Measure the whole train from the recoiling lens, including a partial cross shot. @hot */
  aim(t: number, x: number, y: number, width: number, length: number) {
    const ray = this.view;
    const dx = x - ray.x;
    const dy = y - ray.y;
    const axis = Math.hypot(dx, dy) * length;
    const phase = t * 2.55;
    const train = phase - Math.floor(phase);
    ray.visible = width > 0 && length > 0;
    ray.rotation = Math.atan2(dy, dx);
    this.core.scale.set(axis / 100, width);
    this.arc.x = 0;
    this.arc.rotation = 0;
    this.arc.scale.set(axis / 100, width * Math.sin(22 * t));
    this.charge.visible = width > 0.25;
    slide(this.collar, train, axis, width);
    slide(this.wake, train < 0.5 ? train + 0.5 : train - 0.5, axis, width);
  }

  /** The inner streak cuts through airborne debris. The wide blast stays behind the fighters. @hot */
  transmit(trace: Graphics, side: -1 | 1) {
    const { view, core } = this;
    const width = core.scale.y;
    trace.visible = view.visible && width > 0.25;
    if (!trace.visible) return;
    trace.position.set(side * view.x, view.y);
    trace.rotation = side < 0 ? Math.PI - view.rotation : view.rotation;
    trace.scale.set(core.scale.x, width);
    trace.alpha = 0.87 * ease.linear((width - 0.25) / 0.53);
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
    .poly([
      -55, 0, -47, -6, -31, -10, -11, -11, 8, -14, 30, -10, 46, -7, 55, -1, 50,
      5, 36, 10, 12, 12, -19, 12, -43, 8,
    ])
    .fill(0x260c36)
    .poly([
      -50, 0, -42, -5, -18, -8, 12, -9, 39, -6, 49, 0, 38, 6, 14, 9, -26, 8,
      -39, 5,
    ])
    .fill(0xff3b3b)
    .poly([
      -41, 0, -28, -4, -7, -6, 23, -5, 39, -1, 32, 2, 11, 5, -12, 5, -33, 3,
    ])
    .fill(0xfff17c)
    .poly([
      -54, -2, -50, 4, -34, 8, -7, 11, 22, 10, 43, 6, 52, 0, 48, 6, 31, 11, 7,
      14, -18, 13, -42, 9, -55, 4,
    ])
    .fill(0xffce4d)
    .poly([-34, 9, -10, 11, 0, 13, -17, 13])
    .fill(0xfffee1);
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
    .fill(0xfffee1)
    .poly([-7, 34, -16, 23, -8, 24, -4, 14, 0, 17, 5, 8, 7, 23, 15, 18, 8, 33])
    .fill(0x82eaff)
    .poly([-4, 34, -6, 27, 0, 26, 4, 20, 6, 32])
    .fill(0xffffff);
}

/** The firing direction is mirrored by Encore. This lane owns only its own kick accents. */
export class ScorchedEarth {
  readonly ray: WeatherBeam;
  private readonly foot = new Container({ label: 'scorch' });
  private readonly fault: FaultLine;
  private readonly ground = crater();
  private readonly jet = flame();
  private readonly sparks: Graphics[] = [];

  constructor(_art: FuryArt, layer: Container) {
    this.fault = new FaultLine(layer);
    this.ray = new WeatherBeam(layer);
    this.jet.pivot.set(0, 34);
    this.foot.addChild(this.ground, this.jet);
    layer.addChild(this.foot);
    for (let i = 0; i < 5; i++) {
      const chip = new Graphics()
        .poly([0, 0, -4, -3, -2, -18, 3, -9, 3, -2])
        .fill(i % 3 === 1 ? 0x159af7 : 0xfd5b32)
        .poly([0, 0, -2, -3, -2, -12, 2, -4])
        .fill(i % 3 === 1 ? 0xbcffff : 0xfffd99);
      this.foot.addChild(chip);
      this.sparks.push(chip);
    }
  }

  /** Keep the outside spray on the track under the maximum camera punch. @hot */
  private scatter(t: number, heat: number, snap: number, room: number) {
    for (let i = 0; i < this.sparks.length; i++) {
      const spark = this.sparks[i];
      if (!spark) continue;
      const time = (t - FORECAST.fire) * 3.9 + i * 0.2;
      const p = time - Math.floor(time);
      const side = i % 2 === 0 ? 1 : -1;
      const y = 4 * p * (1 - p);
      spark.position.set(
        side * (7 + p * Math.min(side > 0 ? room - 7 : 72, 45 + 7 * i)),
        -9 - y * (42 + 6 * i + 17 * snap),
      );
      spark.rotation = side * (0.4 + 1.71 * p);
      spark.scale.set((0.65 + snap * 0.42) * heat, y * heat);
    }
  }

  /** Follow the projected leading edge even when it starts on top of a low target. @hot */
  pose(
    t: number,
    x: number,
    rise: number,
    tap: number,
    span: number,
    reach = specialReach('orbital', t),
  ) {
    const live = ease.outQuad((t - FORECAST.fire) / 0.044);
    const answer = ease.outQuad((t - FORECAST.split) / 0.039);
    const recoil = answer * (1 - ease.smoothstep((t - 0.59) / 0.16));
    // The sight already protects both heels. A close hit heats only
    // that lane while the hen is still winding up for the big sweep.
    const burn =
      Math.max(0.73 * tap, live) * (1 - ease.smoothstep((t - 0.91) / 0.09));
    const snap = 0.64 * tap + recoil;
    const aim = ease.linear((t - FORECAST.press) / 0.11);
    const width =
      (0.12 + 0.077 * aim + burn * (0.76 + 0.58 * snap)) *
      (1 - ease.smoothstep((t - 0.94) / 0.06));
    this.fault.pose(t, span, reach);
    this.ray.aim(t, x, -34 - rise, width, 1);
    this.foot.position.set(x, -rise);
    this.foot.alpha = Math.min(1, (1 - t) * 15);
    const room = span / 1.12 - x - 5;
    const across = Math.min(room / 56, 0.56 + 0.44 * burn + 0.16 * snap);
    this.ground.scale.set(across, 0.72 + 0.43 * burn);
    this.jet.visible = burn > 0;
    const outward = ease.linear(
      (t - FORECAST.fire) / (FORECAST.split - FORECAST.fire),
    );
    const recall = ease.linear((t - FORECAST.hatch) / (1 - FORECAST.hatch));
    const height = 0.68 + 0.46 * burn + 0.34 * snap;
    const spread = Math.min(across * (0.93 + 0.16 * snap), room / 63);
    const trail =
      1.7 * (recall * (1 - recall) - outward * (1 - outward)) +
      0.07 * Math.sin(43 * t);
    // The farthest corner of the flame sits 49 across and 87 above its pivot.
    this.jet.rotation = Math.min(trail, (room - 49 * spread) / (height * 87));
    this.jet.scale.set(spread, height);
    this.jet.alpha = burn;
    this.scatter(t, burn, snap, room);
  }
}
