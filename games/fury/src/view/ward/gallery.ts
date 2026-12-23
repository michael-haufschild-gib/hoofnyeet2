import type { Sprite, Texture } from 'pixi.js';
import type { FuryArt } from '../art';
import type { FanId, Supporter } from '../arena/supporters';

// Centre in hundredths of the spectator sheet. Fans pivot at the bottom edge.
type Fit = readonly [
  pattern: number,
  x: number,
  y: number,
  width: number,
  height: number,
  tilt: number,
];
// Negative widths put the long loop behind the far cheek.
const GUESTS: Record<FanId, Fit> = {
  cowFan: [1, 44, 49, -51, 49, -0.08],
  gummyFan: [1, 39, 52, -45, 43, -0.1],
  sealFan: [1, 51, 53, -40, 37, -0.15],
  clerkFan: [1, 48, 45, -37, 37, -0.09],
  mouseFan: [1, 47, 56, -38, 32, -0.07],
  guardFan: [1, 51, 43, -42, 31, -0.17],
};
const STOMACH: Fit = [5, 44, 64, -56, 57, -0.16];
const POSTAGE: Fit = [0, 56, 78, 52, 27, -0.1];

function seats(who: Supporter) {
  if ('fan' in who) return GUESTS[who.fan];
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
    const [, cx, cy, width, height, tilt] = this.fit;
    const turn = body.rotation;
    const c = Math.cos(turn),
      s = Math.sin(turn);
    const side = Math.sign(body.scale.x);
    const scale = body.width * side * 0.01;
    const dx = (cx - 50) * scale;
    const dy = (cy - 100 - height * 0.22) * body.height * 0.01;
    mask.anchor.y = 0.28;
    mask.label = 'ward mask';
    mask.tint = body.tint;
    mask.position.set(body.x + c * dx - s * dy, body.y + s * dx + c * dy);
    mask.scale.set(
      (scale * width) / 144,
      (height * body.height * (1 + 0.24 * look - 0.05 * duck)) / 14400,
    );
    mask.rotation = turn + side * (tilt + 0.08 * duck);
  }
}
