import { fightZoom } from '../controls/gravity';
import type { Layout } from '../stage';

/** The live floor can sit above the nominal one to leave room for the pads. */
export type ContactGrid = Pick<Layout, 'zoom' | 'ground'> & {
  readonly lead?: Readonly<{ strike: number; x: number; y: number; h: number }>;
};

/** A fixed impact on the fighting floor. The surrounding act can reflow independently. */
export class FootworkContact {
  private origin = 0;
  private ground = 0;
  private zoom = 0;
  private px = 0;
  private py = 0;
  private height = 0;
  private last: ContactGrid | undefined;
  x = 0;
  y = 0;
  tall = 0;

  /** A real hit can precede the first paint, including after a skipped frame. */
  set(x: number, y: number, tall: number) {
    this.px = this.x = x;
    this.py = this.y = y;
    this.height = this.tall = tall;
    this.zoom = 0;
    this.last = undefined;
  }

  /** A live resize replaces the grid. Reproject from the original pixels only on a change. @hot */
  project(width: number, height: number, grid?: ContactGrid) {
    if (grid && this.last === grid) return false;
    this.last = grid;
    const cx = width / 2;
    const ground = grid?.ground ?? height * (width < height ? 0.83 : 0.76);
    const zoom = grid?.zoom ?? fightZoom(width, width < height, height);
    if (!this.zoom) {
      this.origin = cx;
      this.ground = ground;
      this.zoom = zoom;
      return true;
    }
    const scale = zoom / this.zoom;
    this.x = cx + (this.px - this.origin) * scale;
    this.y = ground + (this.py - this.ground) * scale;
    this.tall = this.height * scale;
    return true;
  }
}
