import { Container, type Sprite } from 'pixi.js';
import type { FuryArt } from '../../art';
import { pictureOf, stuntProp } from '../../gear/acts';

/** Four loose sheep legs carry one link from the Combine into the Crematorium. */
export class RunningLink {
  readonly view = new Container({ label: 'runaway sausage' });
  readonly hoof: Sprite[] = [];
  readonly casing = new Container({ label: 'casing' });

  constructor(art: FuryArt) {
    for (let i = 0; i < 4; i++) {
      const foot = stuntProp(art, 'paddock', this.view, 2, 42, 'runner');
      foot.anchor.set(0.5, 0.15);
      foot.position.set(-42 + i * 28, 9);
      this.hoof.push(foot);
    }
    const meat = pictureOf(art.stunt('link'), 109);
    meat.rotation = 0.74;
    this.casing.addChild(meat);
    this.view.addChild(this.casing);
  }

  /** The caller supplies carriage, squash and lift. A leap tucks all four feet back. @hot */
  gallop(seconds: number, leap = 0) {
    const stride = Math.sin(22 * seconds);
    for (let i = 0; i < this.hoof.length; i++) {
      const hoof = this.hoof[i];
      if (hoof) hoof.rotation = 0.93 * stride * (i % 2 ? 1 : -1) + leap * 1.1;
    }
  }
}
