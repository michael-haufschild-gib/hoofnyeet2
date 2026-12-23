import { Container, Graphics } from 'pixi.js';
import type {
  GpuScope,
  RenderHost,
} from '../../../../../packages/render/src/index';
import type { FootMark } from '../../sim/types/footwork';
import type { FuryArt } from '../art';
import { PracticeRig } from './drill';
import { PracticeTheatre } from './marquee';
import { FootworkShow } from './performance';

/** The unobstructed rectangle above the pad rail or the Skip button, in stage px. */
export type PracticeWindow = Pick<DOMRect, 'x' | 'y' | 'width' | 'height'>;

/** One overlay on the existing stage. Nothing in the covered arena changes pose or parent. */
export class PracticeStage {
  private readonly root = new Container({ label: 'rehearsal' });
  private readonly back = this.root.addChild(
    new Graphics().rect(0, 0, 1, 1).fill(0x2d1028),
  );
  private readonly set = new PracticeTheatre();
  private readonly covered: Container[] = [];
  rig?: PracticeRig;
  show?: FootworkShow;

  /** Only cover the arena once every actor is ready to appear. */
  mount(
    art: FuryArt,
    render: RenderHost | Pick<RenderHost, 'stage'>,
    scope: GpuScope,
  ) {
    // A drill can open before a level exists or over a live coat. Keep its
    // bakes on the room, and leave offstage poses on the original pictures.
    const painter =
      'renderer' in render
        ? {
            get renderer() {
              return render.renderer;
            },
            passes: render.passes,
            scope: () => scope,
          }
        : undefined;
    this.rig = new PracticeRig(art, painter);
    this.show = new FootworkShow(art);
    this.show.view.visible = false;
    // The same depth as combat keeps every demonstration's moving hooves readable.
    this.root.addChild(this.set.view, this.show.view, this.rig.view);
    for (const view of render.stage.children) {
      if (!view.renderable) continue;
      this.covered.push(view);
      view.renderable = false;
    }
    render.stage.addChild(this.root);
  }

  private block(rig: PracticeRig, bounds: PracticeWindow, playing: boolean) {
    const { x, y, width, height } = bounds;
    const wide = width >= height;
    const zoom = playing
      ? Math.min(width / (wide ? 760 : 580), height / 470)
      : Math.min(width / 454, height / 214);
    const feet = playing
      ? height * (wide ? 0.76 : 0.83)
      : height / 2 + 74 * zoom;
    rig.place(x + width / 2, y, feet, zoom);
    return zoom;
  }

  /** Refit the backdrop to the page, independently of the smaller window between the controls. */
  resize(width: number, height: number) {
    this.back.scale.set(width, height);
  }

  /** True while the show is still running. A null mark keeps the drill on stage. */
  draw(
    bounds: PracticeWindow,
    time: number,
    dt: number,
    mark: FootMark | null,
    age: number,
  ) {
    const { rig, show } = this;
    if (!rig || !show) return false;
    const { x, y, width, height } = bounds;
    const zoom = this.block(rig, bounds, mark !== null);
    this.set.view.position.set(rig.view.x, y);
    this.set.draw(width, height, rig.view.y - y, mark ? age : time, age);
    rig.draw(time, dt, zoom, mark, age);
    if (mark === null) return true;
    show.view.position.set(x, y);
    return show.draw(age, width, height);
  }

  /** Dismantle the overlay and restore only layers that were visible before entry. */
  dispose() {
    this.show?.dispose();
    this.root.destroy({ children: true, context: true });
    this.show = undefined;
    this.rig = undefined;
    for (const view of this.covered)
      if (!view.destroyed) view.renderable = true;
    this.covered.length = 0;
  }
}
