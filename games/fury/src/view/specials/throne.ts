import { Container, type Sprite } from 'pixi.js';
import { ease } from '../../../../../packages/core/src/index';
import type { FuryArt } from '../art';
import { wardrobe } from '../players/pages';
import { Player } from '../players/player';
import { stuntProp } from '../gear/acts';

/** Time relative to the slam. The reader has a fraction of a second to finish the sports section. */
export class FlyingThrone {
  private readonly booth = new Container({ label: 'occupied' });
  private readonly cabin: Sprite;
  private readonly seat: Sprite;
  private readonly door: Sprite;
  private readonly reader: Player;
  private readonly paper: Sprite;
  private readonly roll: Sprite;

  constructor(layer: Container, art: FuryArt) {
    const part = (i: number, h: number, name: string) =>
      stuntProp(art, 'aftershock', this.booth, i, h, name);
    layer.addChild(this.booth);
    this.cabin = part(4, 178, 'privy');
    this.cabin.anchor.set(0.5, 0.96);
    this.cabin.position.set(0, 7);
    this.seat = part(6, 98, 'porcelain');
    this.reader = new Player('sheep', wardrobe(art, 'sheep'));
    this.reader.view.label = 'reader';
    this.booth.addChild(this.reader.view);
    this.paper = part(7, 83, 'gazette');
    this.door = part(5, 152, 'hinge');
    this.door.anchor.set(0.84, 0.5);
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
    this.hinge(t);
    this.cabin.rotation = -0.065 - 0.25 * pop;
    this.cabin.y =
      7 - 29 * Math.sin(pop * Math.PI) + 201 * ease.inQuad(pop * 2);
    this.cabin.alpha = 1 - ease.smoothstep(pop * 2.5 - 0.2);
    this.seat.position.set(-4 + 47 * pop, -33 + pop * (-466 + 562 * pop));
    this.seat.rotation = -0.09 + pop * 6.6;
    this.read(t, pop);
  }

  private hinge(t: number) {
    const open = ease.outCubic((t + 0.09) / 0.16);
    const fling = ease.linear((t - 0.065) / 0.63);
    this.door.visible = fling < 1;
    this.door.position.set(
      25 + 109 * fling,
      -66 + fling * (-562 + 598 * fling),
    );
    this.door.scale.x = 1.06 * (1 - 1.63 * open);
    this.door.rotation = -0.04 + 0.06 * open + 6 * fling;
    this.door.alpha = 1 - ease.smoothstep((fling - 0.7) / 0.3);
  }

  private read(t: number, pop: number) {
    const sheep = this.reader.view;
    const panic = ease.outCubic((t + 0.05) / 0.19);
    const height = pop * (-722 + 811 * pop);
    this.reader.flail(0.28 + t * 1.3 + pop * 2.3);
    sheep.position.set(-12 - 25 * pop, -84 - 11 * panic + height);
    const scale = 0.78 + 0.38 * panic;
    sheep.scale.set(scale);
    sheep.rotation = 0.22 - 0.28 * panic - 5.83 * pop;
    const news = ease.linear((t - 0.024) / 0.8);
    this.paper.position.set(-32 - 97 * news, -62 + news * (-826 + 847 * news));
    this.paper.rotation = -0.16 + news * 8.2 + 0.06 * Math.sin(t * 41);
    this.paper.alpha = 1 - ease.smoothstep((news - 0.71) / 0.29);
    this.roll.visible = t > 0.05;
    this.roll.position.set(
      7 + 21 * Math.sin(pop * 7),
      -34 + pop * (-680 + 688 * pop),
    );
    this.roll.rotation = 2.5 + pop * 10;
    this.roll.scale.set(0.35 + 0.36 * pop);
  }
}
