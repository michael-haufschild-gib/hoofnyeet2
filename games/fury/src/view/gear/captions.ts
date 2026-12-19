import { ringsideAt } from '../../content/ringside';
import { fitWord } from '../controls/keycap';
import { ringLettering } from '../controls/print';
import type { Layout } from '../stage';

/** Give the entrance its own space, and the madness counter a turn between lines. */
const LEAD = 3.8;
const HOLD = 3.4;
const GAP = 1.35;

/** A tiny exchange in the corner. A live boss always gets the seat back. */
export class Captions {
  readonly view = ringLettering(24);
  private stop: number | null = null;
  private age = -LEAD;
  private layout: Layout | null = null;

  /** A whole joke fits at a glance, even when a phone rotates mid-line. */
  update(stop: number | null, layout: Layout, dt: number) {
    if (stop !== this.stop) {
      this.stop = stop;
      this.age = -LEAD;
    }
    this.view.visible = false;
    if (stop === null) return;
    this.age += dt;
    if (this.age < 0) return;
    const cycle = HOLD + GAP;
    const index = Math.floor(this.age / cycle);
    const local = this.age - index * cycle;
    if (index >= 3 || local > HOLD) return;
    const line = ringsideAt(stop)[index];
    if (!line) return;
    if (this.view.text !== line || layout !== this.layout) {
      this.layout = layout;
      this.view.text = line;
      this.view.tint = index === 2 ? 0xffe26f : 0xfff3dd;
      const { ui, board } = layout;
      fitWord(
        this.view,
        board.right,
        board.statusY,
        board.flank,
        22 * ui,
        board.density,
      );
      this.view.x -= this.view.width / 2;
    }
    this.view.visible = true;
    this.view.rotation = -0.055 * Math.max(0, 1 - local * 5);
  }
}
