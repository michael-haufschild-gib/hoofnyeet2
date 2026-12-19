import { Container, Graphics, type Sprite } from 'pixi.js';
import { ease } from '../../../../../packages/core/src/index';
import { FORECAST } from '../../sim/types/special';
import type { FuryArt } from '../art';
import { stuntProp } from '../gear/acts';

/** The two gold triangles share one piece of glass, even as the barrel recoils. */
function badge() {
  const star = new Graphics({ label: 'Star of David' });
  for (const width of [5, 3.1]) {
    const color = width === 5 ? 0x101441 : 0xffde56;
    star
      .poly([0, -17.4, 15.07, 8.7, -15.07, 8.7])
      .stroke({ width, color, join: 'round' });
    star
      .poly([0, 17.4, -15.07, -8.7, 15.07, -8.7])
      .stroke({ width, color, join: 'round' });
  }
  return star;
}

/** All three shots start at the blue glass. The casing slides back on its own pistons. */
export class SkyCannon {
  readonly lens = new Container({ label: 'emitter' });
  readonly port: Sprite;
  private readonly starboard: Sprite;
  private readonly housing = new Container({ label: 'reactor' });
  private readonly west: Sprite;
  private readonly east: Sprite;
  private readonly coil = new Graphics()
    .ellipse(0, 0, 18, 6.8)
    .fill(0x00aafa)
    .ellipse(0, 0, 15, 5.4)
    .fill(0x62fffc)
    .ellipse(0, 0, 10, 4)
    .fill(0xfffff1);
  private readonly wave = new Graphics()
    .ellipse(0, 0, 19, 8)
    .stroke({ width: 3.1, color: 0x123a97 })
    .ellipse(0, 0, 19, 8)
    .stroke({ width: 1.9, color: 0xfff681 });

  constructor(art: FuryArt, layer: Container) {
    const mount = (i: number, h: number, label: string) =>
      stuntProp(art, 'orbital', this.housing, i, h, label);
    layer.addChild(this.lens);
    this.lens.addChild(this.housing);
    this.starboard = mount(10, 93, 'starboard array');
    this.port = mount(10, 93, 'port array');
    this.starboard.anchor.set(0.08, 0.43);
    this.port.anchor.set(0.08, 0.43);
    this.port.position.set(-36, -4);
    this.starboard.position.set(36, -4);
    mount(8, 96, 'satellite body');
    this.housing.addChild(badge());
    this.west = mount(11, 54, 'port fin');
    this.east = mount(11, 54, 'starboard fin');
    for (const fin of [this.west, this.east]) fin.anchor.set(0.563, 0.097);
    this.west.scale.x *= -1;
    this.west.position.set(-35, 20);
    this.east.position.set(35, 20);
    const nozzle = stuntProp(
      art,
      'orbital',
      this.lens,
      9,
      56,
      'weather satellite',
    );
    nozzle.anchor.set(0.5, 113 / 144);
    this.lens.addChild(this.wave, this.coil);
  }

  /** Unfold on approach, then open the gold vanes as the thruster vents. @hot */
  private hinges(t: number, pressure: number, left: number, right: number) {
    const open = ease.outBack(t / 0.159) * (1 - ease.inQuad((t - 0.91) / 0.09));
    const roll = Math.sin(t * 23);
    const bend = (1 - open) * 1.04 + 0.23 - 0.36 * pressure;
    this.port.rotation = bend - 0.061 * roll - 0.2 * left;
    this.starboard.rotation = -bend + 0.043 * roll + 0.2 * right;
    this.port.setSize(45 + 53 * open, 78 + 13 * roll + 11 * left);
    this.port.scale.x = -Math.abs(this.port.scale.x);
    this.starboard.setSize(45 + 53 * open, 78 - 13 * roll + 11 * right);
    const arm = ease.outBack((t - FORECAST.press) / 0.119);
    const vent = 0.08 + 0.52 * arm + 0.46 * pressure + 0.07 * roll;
    this.west.rotation = vent + 0.39 * left;
    this.east.rotation = -vent - 0.39 * right;
    this.housing.y = -49 - 6 * arm - 8 * pressure;
  }

  /** Sparks and muzzle rings expand out of the exact pivot the rays aim from. @hot */
  private discharge(t: number, pressure: number) {
    const load = ease.outQuad((t - FORECAST.press) / 0.111);
    this.coil.scale.set(load * (0.89 + 0.34 * pressure));
    const start = t < FORECAST.split ? FORECAST.fire : FORECAST.split;
    const ring = ease.outQuad((t - start) / 0.163);
    this.wave.visible = ring > 0 && ring < 1;
    this.wave.alpha = 1 - ring;
    this.wave.scale.set(1 + 2.1 * ring);
  }

  /** The shoulder stays high above the scrum. Only the firing throat descends. @hot */
  pose(t: number, top: number, scale: number, left: number, right: number) {
    const enter = ease.outBack(t / 0.174);
    const fire = ease.outQuad((t - FORECAST.fire) / 0.042);
    const shock = ease.outQuad((t - FORECAST.split) / 0.042);
    const pressure =
      fire * (1 - ease.smoothstep((t - 0.383) / 0.129)) +
      shock * (1 - ease.smoothstep((t - 0.568) / 0.14));
    const exit = ease.inQuad((t - 0.904) / 0.096);
    const yaw = Math.sin(14 * t);
    const lens = this.lens;
    lens.position.set(
      (8 * yaw + 7 * (left - right)) * scale,
      top +
        scale *
          (109 -
            6 * pressure +
            3 * Math.cos(26 * t) -
            49 * (1 - enter) -
            76 * exit),
    );
    lens.rotation = 0.082 * yaw + 0.079 * (left - right) + 0.114 * pressure;
    lens.scale.set(scale * (0.78 + 0.22 * enter));
    lens.alpha = Math.max(left, right, ease.linear(t / 0.058)) * (1 - exit);
    this.hinges(t, pressure, left, right);
    this.discharge(t, pressure);
  }
}
