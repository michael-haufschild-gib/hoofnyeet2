import { Container, type Sprite } from 'pixi.js';
import { ease } from '../../../../../packages/core/src/index';
import type { FuryArt } from '../art';
import { stuntProp } from '../gear/acts';

/** The survivor's pants keep rising well after he gets his bearings. */
export class LastLamb {
  private readonly body = new Container({
    label: 'medium rare',
    visible: false,
  });
  private readonly head: Sprite;
  private readonly arm: Sprite;
  private readonly wool: Sprite;
  private readonly pants: Sprite;

  constructor(layer: Container, art: FuryArt) {
    layer.addChild(this.body);
    this.arm = stuntProp(art, 'bunker', this.body, 8, 53, 'thumb up');
    this.arm.anchor.set(0.84, 0.86);
    this.wool = stuntProp(art, 'bunker', this.body, 6, 85, 'soot');
    this.head = stuntProp(art, 'bunker', this.body, 7, 84, 'dazed');
    this.head.anchor.set(0.5, 0.76);
    this.pants = stuntProp(art, 'bunker', layer, 9, 86, 'scorched pants');
    this.pants.visible = false;
  }

  /** One thumbs up before landing back in the blast. */
  pose(t: number, span: number) {
    const { body, head, arm, pants } = this;
    body.visible = t > 0.24 && t < 1.66;
    pants.visible = t > 0.24 && t < 1.89;
    if (!pants.visible) return;
    const u = ease.linear((t - 0.24) / 1.65);
    const arc = 4 * u * (1 - u);
    const x = Math.min(228, span * 0.62);
    pants.position.set(124 - (x + 236) * u, -81 - 264 * arc + 164 * u);
    pants.rotation = u * 12.6;
    if (!body.visible) return;
    const k = ease.linear((t - 0.23) / 1.43);
    const hold = ease.outCubic(k / 0.48) * (1 - ease.inQuad((k - 0.63) / 0.37));
    const spin = ease.outCubic(k / 0.39);
    body.position.set(x * (0.56 + spin * 0.44), 63 - hold * 239);
    body.rotation =
      -6.28 * (1 - spin) + 0.15 * (1 - hold) + 0.22 * Math.sin(k * 8);
    head.position.set(-12 + 24 * spin, -9 - 24 * hold);
    head.rotation = 0.32 * Math.cos(k * 13) + 0.15 * Math.sin(28 * t);
    const offer = ease.outBack((k - 0.33) / 0.23);
    arm.position.set(-12 - 15 * offer, 13);
    arm.rotation = -1.8 + 1.91 * offer;
    this.wool.rotation = 0.26 * Math.sin(k * 9);
    this.wool.scale.y = (85 - 6 * Math.cos(25 * k)) / this.wool.texture.height;
  }
}
