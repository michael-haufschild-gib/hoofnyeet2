import { Graphics } from 'pixi.js';

/** How many flies a thoroughly soaked pony collects. */
const SWARM = 4;

/** Flies, which find a pony once it is wearing enough of other people. */
export class Flies {
  readonly view = new Graphics();

  /**
   * Draws the swarm round (x, y), the pony's middle as it stands, rears or
   * flies: `amount` is 0 for nobody and 1 for all of them.
   */
  update(time: number, amount: number, x: number, y: number) {
    const count = Math.round(Math.max(0, Math.min(1, amount)) * SWARM);
    this.view.visible = count > 0;
    this.view.position.set(x, y);
    this.view.clear();
    for (let i = 0; i < count; i += 1) {
      const turn = time * (2.3 + i * 0.7) + i * 2.1;
      const fx = Math.cos(turn) * (30 + i * 6) + Math.sin(time * 9 + i) * 3;
      const fy = Math.sin(turn * 1.7) * 26 + Math.cos(time * 11 + i) * 3;
      this.view
        .circle(fx - 2, fy - 2.4, 1.7)
        .circle(fx + 2, fy - 2.4, 1.7)
        .fill({ color: 0xffffff, alpha: 0.75 })
        .circle(fx, fy, 2.5)
        .fill(0x17131c);
    }
  }
}
