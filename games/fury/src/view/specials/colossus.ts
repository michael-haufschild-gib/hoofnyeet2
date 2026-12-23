import { Container, type Sprite } from 'pixi.js';
import { ease } from '../../../../../packages/core/src/index';
import type { FuryArt } from '../art';
import { stuntProp } from '../gear/acts';

/** A statue of two golden cheeks with monumental boots. The buttocks hit before the feet. */
export class Colossus {
  private readonly monument = new Container({ label: 'the golden arse' });
  private readonly hips = new Container();
  private readonly tail: Sprite;
  private readonly left: Sprite;
  private readonly right: Sprite;
  private readonly plug: Sprite;

  constructor(layer: Container, art: FuryArt) {
    layer.addChild(this.monument);
    this.plug = stuntProp(art, 'aftershock', this.monument, 8, 279, 'eruption');
    this.plug.anchor.set(0.5, 0.93);
    this.monument.addChild(this.hips);
    this.hips.y = -71;
    const part = (i: number, h: number, name: string) =>
      stuntProp(art, 'aftershock', this.hips, i, h, name);
    // The cut ends swivel behind the cheeks. Only the soles clear the silhouette.
    this.left = part(2, 135, 'left stirrup');
    this.right = part(2, 135, 'right stirrup');
    this.left.anchor.set(104 / 144, 30 / 144);
    this.right.anchor.copyFrom(this.left.anchor);
    this.left.position.set(-70, -17);
    this.right.position.set(70, -17);
    this.right.scale.x *= -1;
    part(0, 226, 'cheeks');
    this.tail = part(1, 142, 'gilded tail');
    this.tail.position.set(0, -36);
    this.tail.anchor.set(0.33, 0.81);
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
    this.hips.rotation = 0.05 * Math.sin(t * 23);
    this.tail.rotation = -0.38 + 0.57 * Math.sin(t * 17) - 0.65 * lift;
    this.plug.visible = t > -0.08;
    this.plug.scale.set(1.52 * crash, 2.05 * crash);
    const kick = ease.outCubic((t + 0.2) / 0.23);
    const follow = Math.sin(Math.PI * ease.linear((t + 0.025) / 0.22));
    const swing = 0.88 - 1.13 * kick - 0.9 * follow;
    this.left.rotation = -swing;
    this.right.rotation = swing;
  }
}
