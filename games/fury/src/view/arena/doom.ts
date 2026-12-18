import { Container, type Renderer } from 'pixi.js';
import { warmMesh } from '../../../../../packages/render/src/index';
import { SunDisc } from '../fx/sun';
import type { Layout } from '../stage';

/** Stops into a lap at which the sun first takes an interest. */
export const SUN_NOTICES = 2;
/** Stops in a lap. The sun that ends one is replaced by a bigger, bluer one. */
export const SUN_LAP = 12;

/**
 * The sun in the sky. It is nearer at every level, until there is not much
 * sky left that is not sun, and then it comes down to settle this in person.
 */
export class DoomSun {
  readonly view = new Container();
  private readonly disc = new SunDisc();
  /** Route stop being played. */
  stop = 0;
  /** True while the sun is down on the track, fighting. */
  down = false;
  private size = 0;

  constructor(renderer: Renderer) {
    warmMesh(renderer, this.disc.view);
    this.view.addChild(this.disc.view);
  }

  /** Grows towards this level's size and bobs about, glaring. */
  update(time: number, dt: number, layout: Layout) {
    const near = (this.stop % SUN_LAP) - SUN_NOTICES + 1;
    this.view.visible = near > 0 && !this.down;
    if (!this.view.visible) return;
    const want = Math.min(layout.ground * 1.15, (64 + near * 30) * layout.zoom);
    this.size += (want - this.size) * Math.min(1, dt * 1.2);
    const close = Math.min(1, near / 12);
    this.disc.view.scale.set(this.size);
    this.disc.view.position.set(
      layout.width * (0.82 - close * 0.3),
      layout.ground * (0.15 + close * 0.16) + Math.sin(time * 0.7) * 5,
    );
    this.disc.update(time, this.stop >= SUN_LAP ? 1 : 0);
  }
}
