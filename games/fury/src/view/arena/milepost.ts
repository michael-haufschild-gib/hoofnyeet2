import { Container, Graphics, Text } from 'pixi.js';
import { ease } from '../../../../../packages/core/src/index';
import { boardLine } from './sign';
import type { Layout } from '../stage';

const WIDE = 178;
/** From the original hinge to the outer edge of the enamel. */
const HEIGHT = 170;
const SILL = 80;
const CENTRE = (SILL + HEIGHT) / 2;
const RIM = 2;
/** World height between the cheering row and the running drumstick. */
const RUNNER_GAP = 120;
/** Two units of ink plus the sideways bounce of a fully extended post. */
const MARGIN = 17;
const CREAM = 0xfff3d6;
/** Seconds the post takes to swing upright. */
const DROP = 0.22;
const SWING = 1.55;
type Road = 'stand' | 'duck';

// Portrait puts the enamel over the second fan. Anchor one pole width
// inside the seat gap, since the whole right stand leans toward the pony.
function portraitStem(x: number) {
  const pitch = 128 * 0.78;
  return (Math.floor(x / pitch) + 0.5) * pitch - 8 - x;
}

/**
 * The board a world plants by the road once its boss is paste: its name and
 * what has become of its population. It is left behind when the pony goes.
 */
export class Milepost {
  readonly view = new Container();
  private readonly pole = new Graphics().rect(-4, -1, 8, 1).fill(0x3a2a22);
  private readonly name = boardLine(19, CREAM, -129);
  private readonly was = boardLine(16, CREAM, -103);
  private readonly now = boardLine(22, 0xffe066, -103);
  private readonly strike = new Graphics();
  private at = 0;
  private road: Road = 'stand';
  /** Seconds since the board went up, or less than nought while it is down. */
  private age = -1;

  constructor() {
    const board = new Graphics()
      .roundRect(-WIDE / 2, -168, WIDE, 86, 9)
      .fill(0x24714a)
      .roundRect(-WIDE / 2, -168, WIDE, 86, 9)
      .stroke({ color: 0x1c0a14, width: 4 })
      .roundRect(-WIDE / 2 + 6, -162, WIDE - 12, 74, 6)
      .stroke({ color: CREAM, width: 2 });
    const head = boardLine(12, CREAM, -151);
    head.text = 'NOW LEAVING';
    this.view.addChild(
      this.pole,
      board,
      head,
      this.name,
      this.was,
      this.strike,
      this.now,
    );
    this.view.visible = false;
  }

  /** True while the board is standing somewhere along the track. */
  get up() {
    return this.age >= 0;
  }

  /** Plants the board at a track position, for a world that held `was`. */
  raise(name: string, was: number, at: number, road: Road = 'stand') {
    this.at = at;
    this.road = road;
    this.age = 0;
    this.name.text = name.toUpperCase();
    this.name.scale.set(1);
    this.name.scale.set(Math.min(1, (WIDE - 26) / this.name.width));
    this.was.text = 'POPULATION ' + was;
    this.was.x = -12;
    const right = this.was.x + this.was.width / 2;
    const digits = String(was).length * 10 + 4;
    this.strike
      .clear()
      .moveTo(right - digits, -98)
      .lineTo(right + 2, -108)
      .stroke({ color: 0xff5a4a, width: 3 });
    this.now.text = '0';
    this.now.x = right + 16;
    this.view.visible = true;
  }

  /** Takes the board down. */
  clear() {
    if (!this.up) return;
    this.age = -1;
    this.view.visible = false;
    for (const line of this.view.children)
      if (line instanceof Text) line.unload();
  }

  private plant(
    x: number,
    rise: number,
    tilt: number,
    scale: number,
    stem: number,
  ) {
    this.view.x = x + stem * scale;
    this.view.scale.set(scale);
    this.view.pivot.set(stem, rise);
    this.view.rotation = tilt;
    this.pole.position.set(stem, 6 / scale + rise);
    this.pole.scale.y = 96 + rise;
  }

  // On the shallow scoreboard both wings belong to the judges. The middle
  // of the two payout rows stays vacant until the gauges return on departure.
  private hoist(layout: Layout, scroll: number, fall: number, wobble: number) {
    const { board, ui, sky, zoom, ground, cx } = layout;
    const left = board.left + board.flank;
    const right = Math.min(
      board.beforePause - 110 * ui,
      board.cashX - board.head,
    );
    const room = sky.verdict.top - board.top;
    const size = Math.min(
      zoom,
      (right - left - 8) / (WIDE + 2 * RIM),
      (room - 8) / (HEIGHT - SILL),
    );
    const scale = size / zoom;
    if (scale < 0.65) return false;
    const x = ((left + right) / 2 - cx) / zoom;
    const height = (ground - board.top - room / 2) / size;
    // Lower under the returning gauges, but leave the rail to jumping fans.
    // The Last Supper also needs a lane overhead for the escaping drumstick.
    const start = Math.max(0, height - CENTRE);
    const end = (this.road === 'duck' ? RUNNER_GAP : 136) / scale - SILL;
    const rise = start - Math.max(0, start - end) * ease.outCubic(scroll / 60);
    // Plant between fans. The extra reach takes a gentler stop at the hinge.
    const stem = Math.min(74, (48 - x) / scale);
    const tilt = fall * fall * fall * fall * SWING + 0.18 * wobble;
    this.plant(Math.min(this.at, x) - scroll, rise, tilt, scale, stem);
    return true;
  }

  /** The board and the speed trap share a counterweight. Return how far the sign has risen. */
  update(dt: number, scroll: number, layout: Layout) {
    if (this.age < 0) return 0;
    this.age += dt;
    const fall = 1 - Math.min(1, this.age / DROP);
    const landed = Math.max(0, this.age - DROP);
    const wobble = Math.exp(-landed * 8) * Math.sin(landed * 28) * 0.07;
    const { board, sky, zoom, ui } = layout;
    const tilt = fall * fall * SWING + wobble;
    const lift = 1 - tilt / SWING;
    if (board.shallow && this.hoist(layout, scroll, fall, wobble)) return lift;
    // Match the safety board across the ring. On short wings, tuck the
    // rim under the last score row so the zero clears the Admiral's lid.
    const top = board.split
      ? Math.max(sky.bottom, board.statusY) + Math.max(4 * ui, 5 * zoom)
      : sky.signTop;
    const height = Math.min(290, (layout.ground - top) / zoom);
    const duck = this.road === 'duck' ? ease.smoothstep(scroll / WIDE) : 0;
    const upright = Math.max(0, height - HEIGHT);
    const clearance = layout.portrait ? RUNNER_GAP - SILL : 0;
    const rise = upright - Math.max(0, upright - clearance) * duck;
    // Inset short screens have no room beyond the lid. Plant the zero
    // in the gap between the Admiral and his throne instead.
    const edge = (board.right - layout.cx) / zoom - WIDE / 2 - MARGIN;
    const wing = board.short && edge < 280 ? Math.min(160, edge) : edge;
    const x = Math.min(this.at, wing);
    const stem = layout.portrait ? portraitStem(x) : 0;
    this.plant(x - scroll, rise, tilt, 1, stem);
    return lift;
  }
}
