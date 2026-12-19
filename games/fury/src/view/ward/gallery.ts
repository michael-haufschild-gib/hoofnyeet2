import type { Sprite, Texture } from 'pixi.js';
import type { FuryArt } from '../art';
import type { Supporter } from '../arena/supporters';

// Centre in hundredths of the spectator sheet. Fans pivot at the bottom edge.
type Fit = readonly [
  pattern: number,
  x: number,
  y: number,
  width: number,
  height: number,
];
const OWL: Fit = [1, 47, 48, 43, 30];
const STOMACH: Fit = [5, 55, 59, 52, 39];
const POSTAGE: Fit = [0, 56, 83, 52, 24];

function seats(who: Supporter) {
  if ('fan' in who) return OWL;
  return who.actor === 'screaming' ? STOMACH : POSTAGE;
}

/** A paper pleat pinned to one audience member. The shared display follows their live flip, squash and flinch. */
export class TicketMask {
  readonly texture: Texture;
  private readonly fit: Fit;
  constructor(art: FuryArt, who: Supporter) {
    this.fit = seats(who);
    this.texture = art.cutout('spacing', this.fit[0]);
  }

  /** Hold both elastic loops when the eye stalks pop out. @hot */
  hold(mask: Sprite, body: Sprite, duck: number, look: number) {
    const [, cx, cy, width, height] = this.fit;
    const turn = body.rotation;
    const c = Math.cos(turn),
      s = Math.sin(turn);
    const scale = body.width * Math.sign(body.scale.x) * 0.01;
    const dx = (cx - 50) * scale;
    const dy = (cy - 100) * body.height * 0.01 + look * 1.6;
    mask.label = 'ward mask';
    mask.tint = body.tint;
    mask.position.set(body.x + c * dx - s * dy, body.y + s * dx + c * dy);
    mask.scale.set(
      (scale * width) / 144,
      (height * body.height * (1 + 0.31 * look - 0.14 * duck)) / 14400,
    );
    mask.rotation = turn - 0.11 * duck;
  }
}
