import { Graphics } from 'pixi.js';

/** How many flies a thoroughly soaked pony collects. */
const SWARM = 4;

/** Flies, which find a pony once it is wearing enough of other people. */
export class Flies {
  readonly view = new Graphics();

  /** Draws the swarm: `amount` is 0 for nobody and 1 for all of them. */
  update(time: number, amount: number) {
    const count = Math.round(Math.max(0, Math.min(1, amount)) * SWARM);
    this.view.visible = count > 0;
    this.view.clear();
    for (let i = 0; i < count; i += 1) {
      const turn = time * (2.3 + i * 0.7) + i * 2.1;
      const x = Math.cos(turn) * (30 + i * 6) + Math.sin(time * 9 + i) * 3;
      const y = -84 + Math.sin(turn * 1.7) * 26 + Math.cos(time * 11 + i) * 3;
      this.view
        .circle(x - 2, y - 2.4, 1.7)
        .circle(x + 2, y - 2.4, 1.7)
        .fill({ color: 0xffffff, alpha: 0.75 })
        .circle(x, y, 2.5)
        .fill(0x17131c);
    }
  }
}
