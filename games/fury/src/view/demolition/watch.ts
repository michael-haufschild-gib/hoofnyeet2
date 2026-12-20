import { type BitmapText, Container, Graphics } from 'pixi.js';
import { ease } from '../../../../../packages/core/src/index';
import type { Side } from '../../sim/types/types';
import type { FuryArt } from '../art';
import { fitWord } from '../controls/keycap';
import { ringLettering } from '../controls/print';
import { pictureOf, stuntProp } from '../gear/acts';
import type { Layout } from '../stage';

const INK = 0x210e25;

/** Wreckage locks around the eyes on this tick of the stopped clock. */
export const SCRAP_CATCH_TICK = 102;

function dial(plate: Graphics, edge: number, wide: boolean, rim: number) {
  plate
    .clear()
    .roundRect(-edge, -47, edge * 2, 96, 25)
    .fill(0x873435)
    .stroke({ width: 7, color: INK })
    .roundRect(-edge, -49, edge * 2, 92, 24)
    .fill(rim)
    .stroke({ width: 5, color: INK })
    .roundRect(8 - edge, -41, edge * 2 - 16, 77, 18)
    .fill(0x4c1a3c)
    .stroke({ width: 4, color: INK })
    .roundRect(11 - edge, -38, edge * 2 - 22, 19, 9)
    .fill(0x682249);
  if (wide) {
    plate.moveTo(-96, -32).lineTo(-96, 27).stroke({ width: 4, color: rim });
  } else {
    plate
      .roundRect(-67, -87, 134, 42, 14)
      .fill(rim)
      .stroke({ width: 6, color: INK });
  }
}

function bounce(k: number) {
  const t = ease.linear(k);
  return 4 * t * (1 - t);
}

/** The stop buttons fly open on impact. A missed deadline leaves the eyes hanging out. */
class WatchButton {
  readonly wing;
  readonly socket = new Container();
  private readonly eye;
  private readonly side;

  constructor(art: FuryArt, layer: Container, side: Side) {
    this.side = side;
    this.wing = stuntProp(art, 'bunker', layer, 1, 67, 'prize wing');
    this.wing.anchor.set(0.12, 0.84);
    this.wing.scale.x *= side;
    this.socket.scale.x = side;
    this.socket.addChild(
      new Graphics()
        .circle(9, 0, 30)
        .fill(0x793637)
        .stroke({ color: INK, width: 6 })
        .circle(9, -3, 26)
        .fill(INK)
        .stroke({ color: 0xffc847, width: 5 }),
    );
    this.eye = this.socket.addChild(pictureOf(art.common('sprites/eye'), 45));
    this.eye.label = 'watch eye';
    this.eye.scale.x *= -1;
  }

  pose(edge: number, ticks: number, won: boolean) {
    const { side, wing, eye } = this;
    const spring = bounce((ticks - 17 - side * 3) / 41);
    const knock = bounce((ticks - SCRAP_CATCH_TICK) / 26);
    const settle = ease.outQuad(ticks / 34);
    wing.visible = won;
    wing.position.set(side * (edge - 53 + 63 * settle), -3);
    wing.rotation =
      side * (1.09 - 0.33 * settle - 0.27 * spring + 0.28 * knock);
    this.socket.x = side * edge;
    if (won) {
      const roll = bounce((ticks - 62) / 49);
      eye.position.set(
        9 + 23 * spring + 10 * knock,
        -3 - 12 * spring + 7 * roll - 16 * knock,
      );
      eye.rotation = 2 * Math.PI * settle + 0.57 * roll - 0.83 * knock;
    } else {
      eye.position.set(9 + 7 * settle, -3 + 18 * settle);
      eye.rotation = -1.2 * settle;
    }
  }
}

/** The stopped watch takes the space of the two retired buttons. Only its fittings move. */
export class PrizeWatch {
  readonly view = new Container({ label: 'prize watch' });
  private readonly left;
  private readonly right;
  private readonly plate = new Graphics();
  private readonly title = ringLettering(40);
  private readonly crown;
  private edge = 0;

  constructor(art: FuryArt) {
    this.view.visible = false;
    this.left = new WatchButton(art, this.view, -1);
    this.right = new WatchButton(art, this.view, 1);
    this.title.label = 'time caption';
    this.title.text = 'TIME';
    this.crown = pictureOf(art.common('sprites/crown'), 37);
    this.crown.label = 'best crown';
    this.crown.anchor.set(0.5, 0.75);
    this.view.addChild(
      this.plate,
      this.title,
      this.left.socket,
      this.right.socket,
      this.crown,
    );
  }

  /** Both flying trophies aim for the same distance from the dial centre. */
  get axle() {
    return this.edge + 15;
  }

  /** Move the live digits intact. Wide phones can fit the tab alongside the entire reading. */
  present(
    layout: Layout,
    top: number,
    clock: BitmapText,
    won: boolean,
    faster: boolean,
  ) {
    const { safe, width, height, board } = layout;
    const span = width - safe.left - safe.right;
    const room = height - safe.bottom - top;
    const wide = span > room * 4.6;
    const edge = wide ? 228 : 164;
    const size = Math.min(
      (span - 8) / (2 * edge + 206),
      (room - 4) / (wide ? 112 : 152),
    );
    this.edge = edge;
    this.view.visible = true;
    this.view.position.set(
      safe.left + span / 2,
      top + room / 2 + (wide ? 0 : 19) * size,
    );
    this.view.scale.set(size);
    const rim = won ? 0xffc831 : 0xb9c8d1;
    dial(this.plate, edge, wide, rim);
    this.title.tint = wide ? rim : 0xfff5cd;
    fitWord(
      this.title,
      wide ? -151 : 0,
      wide ? -2 : -66,
      92,
      38,
      board.density,
    );
    this.crown.visible = faster;
    if (clock.parent !== this.view) this.view.addChild(clock);
    clock.tint = won ? 0xfff5cd : rim;
    fitWord(clock, wide ? 57 : 0, -2, 286, 83, board.density);
  }

  /** On a record the left eye catches the crown on its way back into the socket. */
  pose(ticks: number, won: boolean) {
    this.left.pose(this.edge, ticks, won);
    this.right.pose(this.edge, ticks, won);
    if (!this.crown.visible) return;
    const vault =
      bounce(ticks / 58) +
      0.34 * bounce((ticks - 58) / 26) +
      0.68 * bounce((ticks - SCRAP_CATCH_TICK) / 42);
    this.crown.x = -this.edge - 17 - 32 * vault;
    this.crown.y = -16 - 13 * vault;
    this.crown.rotation = -0.68 - 0.76 * vault;
  }
}
