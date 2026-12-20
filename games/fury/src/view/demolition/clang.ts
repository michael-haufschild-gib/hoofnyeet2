import { Container, Graphics } from 'pixi.js';
import { ease } from '../../../../../packages/core/src/index';
import type { Side } from '../../sim/types/types';

const INK = 0x35162a;
const GOLD = 0xffba23;
const CREAM = 0xfff4cb;

function splinter(tint: number, x: number, y: number) {
  const bit = new Graphics()
    .poly([-7, 1, -1, -5, 24, -1, 2, 5])
    .fill(tint)
    .stroke({ color: INK, width: 2.5, join: 'round' })
    .poly([-3, -1, 0, -4, 16, -1])
    .fill(CREAM);
  bit.rotation = Math.atan2(y, x);
  return { bit, x, y, reach: y < 0 ? 59 : 39, lift: y < 0 ? 9 : 0 };
}

// The middle stays clear so the planted shoe and the folding panel can still be seen.
function teeth() {
  return new Graphics()
    .poly([-6, -7, -33, -33, -6, -23, -9, -59, 6, -31, 31, -46, 13, -13])
    .fill(GOLD)
    .stroke({ color: INK, width: 3, join: 'round' })
    .poly([-4, -8, -20, -26, -1, -19, -4, -40, 6, -24, 19, -33, 11, -13])
    .fill(CREAM)
    .poly([-8, 9, -18, 26, -1, 20, 9, 32, 10, 18, 29, 25, 13, 7])
    .fill(CREAM)
    .stroke({ color: INK, width: 3, join: 'round' });
}

/** One independent set of sparks per hoof. Simultaneous strikes share the panel, never the recoil. */
export class ScrapClang {
  readonly view;
  private readonly bite = teeth();
  private readonly trails = [
    splinter(CREAM, -0.725, -0.69),
    splinter(GOLD, 0.725, -0.69),
    splinter(CREAM, -0.9, 0.435),
    splinter(GOLD, 0.9, 0.435),
  ];
  private readonly side;
  private start = -100;
  private size = 1;

  constructor(side: Side) {
    this.side = side;
    this.view = new Container({
      label: side === -1 ? 'hoof sparks' : 'yeet sparks',
    });
    this.view.scale.x = -side;
    this.view.addChild(this.bite);
    for (const sliver of this.trails) this.view.addChild(sliver.bit);
  }

  hit(tick: number, hard: boolean, split: boolean) {
    this.start = tick;
    this.size = (hard ? 1 : 0.72) * (split ? 1.22 : 1);
  }

  pose(tick: number, edge: number, height: number) {
    const age = tick - this.start;
    this.view.visible = age >= 0 && age < 21;
    if (!this.view.visible) return;
    this.view.position.set(this.side * edge, -height);
    const spread = ease.outQuad(age / 19);
    this.bite.scale.set(this.size * (0.68 + 0.43 * ease.outQuad(age / 6)));
    this.bite.alpha = ease.smoothstep((13 - age) / 9);
    this.bite.rotation = -0.18 + spread * 0.43;
    const fade = ease.smoothstep((21 - age) / 12);
    const length = this.size * (0.35 + 0.56 * spread);
    const width = this.size * (1 - spread * 0.66);
    for (const trail of this.trails) {
      const bit = trail.bit;
      const reach = this.size * (12 + spread * trail.reach);
      bit.x = trail.x * reach;
      bit.y = trail.y * reach - trail.lift * spread;
      bit.scale.set(length, width);
      bit.alpha = fade;
    }
  }
}
