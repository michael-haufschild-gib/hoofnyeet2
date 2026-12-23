import { Container, type Sprite } from 'pixi.js';
import { ease } from '../../../../../packages/core/src/index';
import type { FuryArt } from '../art';
import { stuntProp } from '../gear/acts';

/** A corn cob swings free of its handle. The ankle drives into a second flying kick. */
export class BlackBeltTwin {
  readonly view = new Container({ label: 'sensei' });
  private readonly hand = new Container({ label: 'swing' });
  private readonly twirl = new Container({ label: 'nunchucks' });
  private readonly tails: Sprite;
  private readonly quiet: Sprite;
  private readonly shout: Sprite;
  private readonly ankle: Sprite;
  private readonly fist: Sprite;
  private readonly tip: Sprite;
  private readonly scythe: Sprite;
  private readonly scarf: Sprite;

  constructor(art: FuryArt) {
    const part = (i: number, height: number, label: string) =>
      stuntProp(art, 'shitstorm', this.view, i, height, label);
    this.scythe = part(11, 148, 'roundhouse');
    this.scythe.position.set(13, -5);
    this.scythe.anchor.set(0.12, 0.56);
    this.tails = part(3, 85, 'bandanna');
    this.tails.anchor.set(0.88, 0.41);
    this.tails.position.set(-30, -7);
    this.ankle = part(5, 88, 'high kick');
    this.ankle.anchor.set(0.18, 0.7);
    this.ankle.position.set(5, 31);
    this.fist = part(4, 81, 'jab');
    this.fist.position.set(51, 11);
    this.fist.anchor.set(0.13, 0.58);
    part(0, 127, 'belt').position.set(0, -12);
    this.quiet = part(1, 58, 'grit');
    this.shout = part(2, 61, 'kiai');
    // Keep the pupils on the same line when the jaw drops.
    this.quiet.anchor.set(76 / 144, 60 / 144);
    this.shout.anchor.set(73 / 144, 44 / 144);
    this.view.addChild(this.hand);
    this.hand.addChild(this.twirl);
    const handle = stuntProp(art, 'shitstorm', this.twirl, 6, 51, 'handle');
    handle.anchor.set(62 / 144, 112 / 144);
    handle.rotation = -0.17;
    this.tip = stuntProp(art, 'shitstorm', this.twirl, 6, 60, 'corn');
    this.tip.anchor.set(62 / 144, 133 / 144);
    this.tip.position.set(-0.5, -37);
    this.scarf = stuntProp(art, 'shitstorm', this.hand, 4, 53, 'grip');
    this.scarf.anchor.set(93 / 144, 68 / 144);
    this.scarf.scale.x *= -1;
  }

  /** Strike on a press, wind up with a hiss and disappear into the dragon's jaws. @hot */
  pose(t: number, snap: number) {
    const k = ease.smoothstep((t - 0.35) / 0.12);
    this.view.visible = k < 1;
    if (!this.view.visible) return;
    const kick = Math.sin(42 * t);
    const punch = Math.max(snap, Math.max(0, kick));
    const leap = Math.sin(Math.PI * ease.linear(t / 0.45));
    const size = (0.55 + 0.53 * ease.outCubic(t / 0.075)) * (1 - 0.97 * k);
    this.view.scale.set(
      size * (1 + 0.09 * punch),
      size * (1 - 0.09 * punch + 0.16 * k),
    );
    this.view.rotation = -0.19 + 0.36 * punch + k * 4;
    this.scythe.rotation = 18 * t - 1.8;
    this.scythe.alpha = 0.53 + 0.46 * punch;
    this.quiet.visible = punch < 0.57;
    this.shout.visible = !this.quiet.visible;
    this.quiet.position.set(10 + 4 * leap + 2 * punch, 6 - 5 * punch);
    this.shout.position.copyFrom(this.quiet.position);
    this.tails.rotation = 0.18 + 0.25 * Math.sin(47 * t);
    this.tails.scale.x = 0.4 + leap * 0.31;
    this.ankle.rotation = 0.84 - 1.23 * Math.max(0, -kick);
    this.ankle.scale.x = 0.24 + 0.53 * Math.max(0, -kick);
    this.fist.x = 19 + 16 * punch;
    this.fist.scale.x = 0.25 + 0.36 * punch;
    this.fist.rotation = 0.25 - 0.48 * punch;
    this.hand.y = 15 + 12 * Math.cos(t * 35);
    this.hand.x = -39 - 9 * punch;
    this.scarf.rotation = -0.42 * kick;
    this.twirl.rotation = -35 * t;
    this.tip.rotation = 0.57 + 0.29 * Math.sin(39 * t);
  }
}
