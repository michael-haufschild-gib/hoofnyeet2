import { Container, type Sprite } from 'pixi.js';
import { ease } from '../../../../../packages/core/src/index';
import { DETONATION_TICKS } from '../../sim/combat/detonation';
import type { FuryArt } from '../art';
import { stuntProp } from '../gear/acts';

/** A casing drops out of the takeoff and plants nose up by the landing spot. */
export class Warhead {
  private readonly target: Sprite;
  private readonly casing: Sprite;
  private readonly sparks: Sprite[] = [];
  private readonly cinders = new Container({
    label: 'somersault sparks',
    visible: false,
  });
  private readonly smoke: Sprite;

  constructor(floor: Container, actors: Container, art: FuryArt) {
    this.target = stuntProp(art, 'bunker', floor, 4, 60, 'ground target');
    this.smoke = stuntProp(art, 'bunker', actors, 11, 100, 'exhaust');
    this.casing = stuntProp(art, 'bunker', actors, 10, 86, 'warhead');
    this.smoke.zIndex = 12;
    this.casing.zIndex = 13;
    this.cinders.zIndex = 12;
    this.smoke.visible = false;
    this.target.visible = false;
    this.casing.visible = false;
    actors.addChild(this.cinders);
    for (let i = 0; i < 9; i++)
      this.sparks.push(stuntProp(art, 'bunker', this.cinders, 5, 31, 'comet'));
  }

  /** The hooves launch off the casing, then crush it at the bottom of the dive. */
  pose(tick: number, x: number, y: number) {
    const t = tick / DETONATION_TICKS;
    this.cinders.visible = t > 0.083 && t < 1;
    this.target.visible = t >= 0 && t < 1.095;
    this.casing.visible = t > 0.085 && t < 1;
    this.smoke.visible = t > 0.065 && t < 0.52;
    if (!this.target.visible) return;
    this.target.position.set(0, 3);
    this.target.setSize(
      176 * ease.outBack(t / 0.27),
      53 * ease.outQuad(t / 0.16),
    );
    this.target.alpha = 1 - ease.smoothstep((t - 0.96) / 0.135);
    if (this.smoke.visible) {
      const swell = ease.outQuad((t - 0.065) / 0.46);
      this.smoke.position.set(0, -7 - swell * 54);
      this.smoke.setSize(swell * 270, 36 + 58 * swell);
      this.smoke.alpha = 1 - swell * swell;
    }
    if (this.casing.visible) this.drop(t);
    if (this.cinders.visible) this.spin(t, x, y);
  }

  private drop(t: number) {
    const p = ease.linear((t - 0.085) / 0.49);
    const bounce = ease.linear((t - 0.575) / 0.21);
    const squish = ease.inQuad((t - 0.93) / 0.07);
    const hop = 4 * bounce * (1 - bounce);
    const grow = ease.outBack(p / 0.66);
    const strike = 1 - ease.outQuad(Math.abs(t - 0.575) / 0.08);
    const height = (95 - 18 * strike) * (1 - 0.78 * squish);
    this.casing.position.set(
      -15 * Math.sin(2 * Math.PI * p),
      -49 - height * 0.02 - 49 * 4 * p * (1 - p) - 18 * hop + 32 * squish,
    );
    this.casing.rotation = 0.5 * Math.PI + 3.75 * (1 - p) - 0.35 * hop;
    this.casing.setSize(height * grow, (81 + 28 * squish + 13 * strike) * grow);
  }

  /** The trail rotates the same way on every tap, even as the head changes sides. @hot */
  private spin(t: number, x: number, y: number) {
    this.cinders.position.set(x, y);
    const heat =
      ease.outQuad((t - 0.08) / 0.14) * (1 - ease.inQuad((t - 0.8) / 0.2));
    for (let i = 0; i < this.sparks.length; i++) {
      const spark = this.sparks[i];
      if (!spark) continue;
      const k = i % 3;
      const phi = t * 14.5 + ((i - k) * Math.PI * 2) / 9 - k * 0.48;
      const radius = (118 - k * 6 + 12 * Math.sin(t * 13)) * heat;
      spark.position.set(radius * Math.cos(phi), 0.87 * radius * Math.sin(phi));
      spark.rotation = phi + Math.PI / 2;
      spark.setSize((98 - 23 * k) * heat, (45 - 10 * k) * heat);
    }
  }
}
