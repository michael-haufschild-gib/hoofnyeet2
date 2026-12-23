import { Container, type Sprite } from 'pixi.js';
import { ease } from '../../../../../packages/core/src/index';
import type { FuryArt } from '../art';
import { Player } from '../players/player';
import { stuntProp } from '../gear/acts';

/** Time relative to the slam. The reader has a fraction of a second to finish the sports section. */
export class FlyingThrone {
  private readonly booth = new Container({ label: 'occupied' });
  private readonly inside = new Container();
  private readonly cabin: Sprite;
  private readonly seat: Sprite;
  private readonly door: Sprite;
  private readonly reader: Player;
  private readonly paper: Sprite;
  private readonly roll: Sprite;

  constructor(layer: Container, art: FuryArt) {
    const part = (i: number, h: number, name: string, host = this.booth) =>
      stuntProp(art, 'aftershock', host, i, h, name);
    layer.addChild(this.booth);
    this.cabin = part(4, 178, 'privy');
    this.cabin.anchor.set(0.5, 0.96);
    this.cabin.position.set(0, 7);
    this.booth.addChild(this.inside);
    this.inside.pivot.set(-12, -71);
    this.seat = part(6, 98, 'porcelain', this.inside);
    this.reader = new Player('sheep', art);
    this.reader.view.label = 'reader';
    this.inside.addChild(this.reader.view);
    this.paper = part(7, 83, 'gazette', this.inside);
    this.door = part(5, 146, 'hinge');
    this.door.anchor.set(0.75, 0.5);
    this.roll = part(11, 72, 'bog roll');
  }

  /** The shell lifts just far enough to show the occupant before blowing apart. @hot */
  pose(t: number, x: number) {
    const booth = this.booth;
    booth.visible = t >= -0.31 && t < 1.09;
    if (!booth.visible) return;
    const rise = ease.outCubic((t + 0.31) / 0.23);
    const pop = ease.linear((t - 0.08) / 0.91);
    booth.position.set(x, 2);
    booth.scale.set(0.76 + 0.24 * rise, rise);
    booth.rotation = 0.026 * Math.sin(71 * t) * (1 - pop);
    booth.alpha = 1 - ease.smoothstep((t - 0.87) / 0.2);
    const launch = ease.smoothstep((t - 0.08) / 0.14);
    this.hinge(t, launch);
    this.cabin.rotation = -0.065 - 0.25 * pop;
    this.cabin.y =
      7 - 29 * Math.sin(pop * Math.PI) + 201 * ease.inQuad(pop * 2);
    this.cabin.alpha = 1 - ease.smoothstep(pop * 2.5 - 0.2);
    this.seat.position.set(-4 + 47 * pop, -33 + pop * (-466 + 562 * pop));
    this.seat.rotation = -0.09 + pop * 6.6;
    this.read(t, pop, launch);
  }

  private hinge(t: number, launch: number) {
    const open = ease.outCubic((t + 0.09) / 0.16);
    const fling = ease.linear((t - 0.065) / 0.63);
    // Keep the newspaper and fleece inside the jamb until the panel clears them.
    const reveal = ease.smoothstep((open - 0.05) / 0.92);
    this.inside.scale.set(0.46 + 0.54 * reveal, 0.63 + 0.37 * reveal);
    this.inside.position.set(-25 + 13 * launch, -76 + 5 * reveal);
    this.door.visible = fling < 1;
    this.door.position.set(
      9 + 16 * launch + 109 * fling,
      -72 + 6 * launch + fling * (-562 + 598 * fling),
    );
    this.door.scale.x = 0.92 * (1 - 2 * open);
    this.door.rotation = -0.065 + 6 * fling;
    this.door.alpha = 1 - ease.smoothstep((fling - 0.7) / 0.3);
  }

  private read(t: number, pop: number, launch: number) {
    const sheep = this.reader.view;
    const panic = ease.outCubic((t + 0.05) / 0.19);
    const height = pop * (-722 + 811 * pop);
    this.reader.flail(0.28 + t * 1.3 + pop * 2.3);
    sheep.position.set(-12 - 25 * pop, -66 - 18 * launch - 11 * panic + height);
    const scale = 0.78 + 0.38 * panic;
    sheep.scale.set(-scale, scale);
    sheep.rotation = 0.22 - 0.28 * panic - 5.83 * pop;
    const news = ease.linear((t - 0.024) / 0.8);
    this.paper.position.set(
      -41 - 88 * news - 41 * ease.outCubic(6 * news) * (1 - news),
      -52 - 10 * launch + news * (-826 + 847 * news),
    );
    this.paper.rotation = -0.16 + news * 8.2 + 0.06 * Math.sin(t * 41);
    this.paper.alpha = 1 - ease.smoothstep((news - 0.71) / 0.29);
    this.roll.visible = t > 0.05;
    this.roll.position.set(
      -6 + 13 * launch + 21 * Math.sin(pop * 7),
      -34 + pop * (-680 + 688 * pop),
    );
    this.roll.rotation = 2.5 + pop * 10;
    this.roll.scale.set(0.35 + 0.36 * pop);
  }
}
