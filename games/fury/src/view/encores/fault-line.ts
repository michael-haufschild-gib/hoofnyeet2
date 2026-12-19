import { Container, Graphics } from 'pixi.js';
import { ease } from '../../../../../packages/core/src/index';
import { specialReach } from '../../sim/combat/special';
import { FORECAST } from '../../sim/types/special';
import { laneDepth, laneRise } from '../players/runway';

const NEAR = specialReach('orbital', FORECAST.fire);
const FAR = specialReach('orbital', FORECAST.split);

function glass() {
  return new Graphics()
    .poly([
      0, -7, 26, -10, 34, -6, 54, -8, 60, -5, 79, -9, 100, -7, 100, 7, 66, 10,
      55, 7, 41, 13, 42, 8, 0, 7,
    ])
    .fill(0x36132f)
    .poly([
      0, -4, 15, -6, 43, -3, 69, -7, 83, -3, 100, -4, 100, 4, 68, 3, 51, 6, 24,
      3, 0, 4,
    ])
    .fill(0xef4425)
    .poly([
      0, -1, 22, -3, 33, -1, 49, -2, 67, 1, 88, -3, 100, -1, 100, 1, 55, 3, 29,
      1, 12, 3, 0, 1,
    ])
    .fill(0xffc345);
}

function shock() {
  const rim = [
    -65, 0, -62, -4, -53, -8, -40, -11, -24, -13, 0, -14, 24, -13, 40, -11, 53,
    -8, 62, -4, 65, 0, 62, 4, 53, 8, 40, 11, 24, 13, 0, 14, -24, 13, -40, 11,
    -53, 8, -62, 4,
  ];
  return new Graphics()
    .poly(rim)
    .stroke({ color: 0x421641, width: 4 })
    .poly(rim)
    .stroke({ color: 0xffde5f, width: 2.5 })
    .poly([
      -73, 1, -66, 8, -50, 14, -32, 17, 4, 19, 29, 17, 6, 21, -25, 20, -45, 18,
      -65, 12,
    ])
    .fill(0x6bf4ff)
    .poly([54, -13, 69, -9, 74, -3, 70, 6, 70, -1, 66, -7])
    .fill(0x6bf4ff)
    .poly([
      -52, 8, -36, 10, -40, 7, -5, 12, 42, 9, 36, 13, 53, 10, 33, 16, -6, 17,
      -36, 14,
    ])
    .fill(0xfff9dd);
}

/** A blast stays at the place where it landed, even when the lens takes aim elsewhere. @hot */
function spread(
  view: Graphics,
  p: number,
  x: number,
  depth: number,
  span: number,
) {
  view.visible = p >= 0 && p < 1;
  if (!view.visible) return;
  const swell = 0.28 + 0.72 * ease.outQuad(p);
  const room = (span / 1.12 - x - 5) / 74;
  view.position.set(x, -laneRise(depth));
  view.scale.set(swell * Math.min(1, room), 0.67 * swell);
  view.alpha = 1 - ease.smoothstep((p - 0.41) / 0.59);
}

/** Two pressure fronts expand at the extremes of the orbital sweep. A strip of
 * molten glass follows the curve of the track between those strikes. */
export class FaultLine {
  private readonly first = shock();
  private readonly last = shock();
  private readonly seam = new Container({ label: 'glass' });

  constructor(layer: Container) {
    this.first.label = 'first shock';
    this.last.label = 'outer shock';
    this.seam.addChild(glass(), glass(), glass());
    layer.addChild(this.seam, this.first, this.last);
  }

  /** Reproject from the sim after a hitch or rotation. Once the beam starts
   * back, the mark at the far end cools in place. @hot */
  pose(t: number, span: number, reach: number) {
    const bank = laneDepth(span, FAR);
    spread(this.first, (t - FORECAST.fire) / 0.22, NEAR, 0, span);
    spread(this.last, (t - FORECAST.split) / 0.31, FAR - bank, bank, span);
    const seam = this.seam;
    seam.visible = t > FORECAST.fire && t < 0.98;
    if (!seam.visible) return;
    seam.alpha =
      1 - ease.smoothstep((t - FORECAST.hatch) / (0.98 - FORECAST.hatch));
    const tip = t < FORECAST.split ? reach : FAR;
    let x = NEAR;
    let y = 0;
    const stride = (FAR - NEAR) / seam.children.length;
    for (let i = 0; i < seam.children.length; i++) {
      const strip = seam.children[i];
      if (!strip) continue;
      const d = Math.min(tip, NEAR + (i + 1) * stride);
      const depth = laneDepth(span, d);
      const nextX = d - depth;
      const nextY = -laneRise(depth);
      strip.visible = nextX > x;
      strip.position.set(x, y);
      strip.rotation = Math.atan2(nextY - y, nextX - x);
      strip.scale.x = Math.hypot(nextX - x, nextY - y) / 100;
      x = nextX;
      y = nextY;
    }
  }
}
