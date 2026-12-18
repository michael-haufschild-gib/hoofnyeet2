import { Container, type Sprite } from 'pixi.js';
import { ease } from '../../../../../packages/core/src/index';
import type { FuryArt } from '../art';
import type { Side } from '../../sim/types/types';
import { stuntProp } from '../gear/acts';

/** A statue of two golden cheeks with monumental boots. The buttocks hit before the feet. */
export class Colossus {
  private readonly monument = new Container({ label: 'the golden arse' });
  private readonly rump: Sprite;
  private readonly tail: Sprite;
  private readonly left: Sprite;
  private readonly right: Sprite;
  private readonly plug: Sprite;

  constructor(layer: Container, art: FuryArt) {
    const part = (i: number, h: number, name: string) =>
      stuntProp(art, 'aftershock', this.monument, i, h, name);
    layer.addChild(this.monument);
    this.plug = part(8, 279, 'eruption');
    this.plug.anchor.set(0.5, 0.93);
    this.rump = part(0, 226, 'cheeks');
    this.rump.position.set(0, -71);
    this.tail = part(1, 142, 'gilded tail');
    this.tail.position.set(9, -103);
    this.tail.anchor.set(0.33, 0.81);
    this.left = part(2, 135, 'left stirrup');
    this.right = part(2, 135, 'right stirrup');
  }

  /** The slam stops at ground level as the animated legs follow through on either side. @hot */
  pose(t: number, drop: number) {
    const body = this.monument;
    body.visible = t < 0.47;
    if (!body.visible) return;
    const flight = ease.linear(1 + t / drop);
    const crash = ease.outCubic((t + 0.05) / 0.08);
    const decay = ease.smoothstep((t - 0.19) / 0.28);
    const lift = flight * (1 - flight) * 4;
    const bounce = ease.linear(t / 0.27);
    const h = lift * 133 + 109 * bounce * (1 - bounce);
    body.y = 4 - h;
    const spring = Math.sin(bounce * Math.PI * 2);
    const swell = 0.38 + 0.64 * ease.outCubic(flight * 1.37);
    body.scale.set(
      swell * (1 + 0.17 * spring),
      swell * (1 - 0.32 * spring) * (1 - 0.85 * decay),
    );
    body.alpha = (1 - decay) * ease.outQuad(flight * 4);
    this.rump.rotation = 0.05 * Math.sin(t * 23);
    this.tail.rotation = -0.38 + 0.57 * Math.sin(t * 17) - 0.65 * lift;
    this.plug.visible = t > -0.08;
    this.plug.scale.set(1.52 * crash, 2.05 * crash);
    this.hoof(this.left, -1, t, lift);
    this.hoof(this.right, 1, t, lift);
  }

  private hoof(leg: Sprite, side: Side, t: number, lift: number) {
    const kick = ease.outCubic((t + 0.2) / 0.23);
    const spring = Math.sin(Math.PI * ease.linear((t + 0.025) / 0.22));
    leg.scale.x = -side * 0.93;
    leg.position.set(side * (71 + 44 * kick), -61 - 30 * lift - 61 * spring);
    leg.rotation = side * (1.08 - 1.12 * kick - 0.8 * spring);
  }
}
