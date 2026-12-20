import { Container, type RenderTexture, Sprite, type Texture } from 'pixi.js';
import {
  type GpuScope,
  rebuildGroups,
} from '../../../../../packages/render/src/index';
import type { BakeHost } from '../../../../../packages/rig-pixi/src/index';

/** Half the width of the stained ground strip, in world units. */
const STRIP = 900;
/** Texels per world unit in the stain texture. */
const DENSITY = 1.1;
/** A long frame can land a whole spray. Spill it in order instead of dropping marks. */
const BATCH = 32;

/** Blood on the moving floor, painted in landing order into one persistent texture. */
export class StainStrip {
  readonly view: Sprite;
  private readonly host: Pick<BakeHost, 'renderer'>;
  private readonly splat: Texture;
  private readonly target: RenderTexture;
  private readonly blank = new Container();
  private readonly marks = new Container<Sprite>();
  private pending = 0;

  constructor(
    host: Pick<BakeHost, 'renderer'>,
    scope: Pick<GpuScope, 'target'>,
    splat: Texture,
  ) {
    this.host = host;
    this.splat = splat;
    this.target = scope.target({
      w: STRIP * 2 * DENSITY,
      h: 150 * DENSITY,
      label: 'gore:stains',
      redraw: (target) => {
        // Same-size sprays reuse a detached batch outside the stage rebuild.
        rebuildGroups(this.marks);
        this.scrub(target);
      },
    });
    this.view = new Sprite(this.target);
    this.view.position.set(-STRIP, -14);
    this.view.scale.set(1 / DENSITY);
    this.view.alpha = 0.88;
  }

  /** Only marks on the strip may spend the shared random rolls for size and rotation. */
  place(x: number, depth: number, color: number) {
    if (Math.abs(x) > STRIP - 40) return null;
    if (this.pending === BATCH) this.flush();
    let stamp = this.marks.children[this.pending];
    if (!stamp) {
      stamp = this.marks.addChild(new Sprite(this.splat));
      stamp.anchor.set(0.5);
      stamp.alpha = 0.8;
    }
    this.pending += 1;
    stamp.visible = true;
    stamp.tint = color;
    stamp.position.set((x + STRIP) * DENSITY, (depth + 14) * DENSITY);
    return stamp;
  }

  /** Paint once all the frame's impacts, landings and weapon finishes have landed. */
  flush() {
    if (!this.pending) return;
    for (let i = this.pending; i < this.marks.children.length; i += 1) {
      const spare = this.marks.children[i];
      if (!spare?.visible) break;
      spare.visible = false;
    }
    this.host.renderer.render({
      container: this.marks,
      target: this.target,
      clear: false,
    });
    this.pending = 0;
  }

  /** A change of world puts the clean strip back at its starting position. */
  wipe() {
    this.view.x = -STRIP;
    this.scrub(this.target);
  }

  private scrub(target: RenderTexture) {
    this.pending = 0;
    this.host.renderer.render({ container: this.blank, target, clear: true });
  }

  /** Pixi keeps a batch for each offstage render root until that root is destroyed. */
  dispose() {
    this.pending = 0;
    this.blank.destroy();
    this.marks.destroy({ children: true });
  }
}
