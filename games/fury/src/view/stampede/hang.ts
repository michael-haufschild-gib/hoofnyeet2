import { Sprite, type Container } from 'pixi.js';
import { ease } from '../../../../../packages/core/src/index';
import type { Side } from '../../sim/types/types';
import type { FuryArt } from '../art';
import { HEADROOM, type Layout } from '../stage';

/** A half-second after the real strike, all the ribs pull free at once. */
export const RIB_SNAP = 60;

/** A shoulder-width strip above the action, even when the phone is sideways. */
export function roomForRibs(layout: Layout) {
  return layout.lane - layout.board.bottom >= Math.max(40, 64 * layout.zoom);
}

/** The passenger and its own rib leave the wheel together. Only the loose blood needs new sprites. */
export class HangTime {
  private readonly art: FuryArt;
  private readonly drops: Sprite[] = [];
  private seat = -1;
  private neighbours = 1;
  private side: Side = 1;
  private x = 0;
  private y = 0;
  private angle = 0;
  private size = 1;

  constructor(art: FuryArt) {
    this.art = art;
  }

  private seatDrops(view: Container) {
    for (let i = 0; i < 2; i++) {
      const drop = new Sprite(this.art.common('carnage/droplet'));
      drop.label = 'hanging drop';
      drop.anchor.set(0.5);
      drop.visible = false;
      view.addChildAt(drop, 0);
      this.drops.push(drop);
    }
  }

  /** Capture a live pose on the takeoff tick, even between display frames. */
  catch(
    view: Container,
    slot: number,
    seats: number,
    side: Side,
    blood: number,
  ) {
    if (!this.drops.length) this.seatDrops(view);
    this.seat = Math.floor(slot / 2);
    this.neighbours = Math.floor((seats - 1 - (slot % 2)) / 2);
    this.side = slot % 2 === 0 ? side : side === 1 ? -1 : 1;
    this.x = view.x;
    this.y = view.y;
    this.angle = view.rotation;
    this.size = view.scale.y;
    for (const d of this.drops) d.tint = blood;
  }

  private spill(view: Container, up: number, drift: number, out: number) {
    const c = Math.cos(view.rotation);
    const s = Math.sin(view.rotation);
    let n = 0;
    for (const drop of this.drops) {
      const dir = n ? 1 : -1;
      const x = -this.side * (14 + 13 * n + 125 * out);
      const y = dir * (11 + 18 * drift + 62 * out * out);
      drop.visible = up > 0.46;
      drop.position.set(x * c + y * s, y * c - x * s);
      drop.rotation = -view.rotation + this.side * 1.2;
      drop.setSize(9 + n * 3, 14 + n * 4 + 24 * out);
      n++;
    }
  }

  /** Ballistic entry, nearly weightless drift and a split to both sides of the live lane. */
  pose(
    view: Container,
    face: Sprite,
    bone: Sprite,
    layout: Layout,
    age: number,
  ) {
    const { seat, side } = this;
    if (seat < 0) return false;
    const up = ease.outCubic((age - seat * 1.5) / 23);
    const drift = ease.linear((age - 24) / 36);
    const out = ease.linear((age - RIB_SNAP) / 30);
    const room = Math.max(0, layout.lane - layout.board.bottom) / layout.zoom;
    // On a phone the two wings borrow the empty headline above the hats.
    const { board, sky, zoom } = layout;
    const gap = Math.max(0, (sky.bottom - board.bottom) / zoom);
    const band = board.split ? room - gap : Math.min(room, gap);
    const elbow = ease.smoothstep((band - 80) / 48);
    const crest = board.split ? band * 0.5 : room - band * 0.5 + 8 * elbow;
    const last = Math.min(layout.span - 64, 454);
    const first = last * (this.neighbours === 1 ? 0.49 : 0.26);
    const pitch = (last - first) / this.neighbours;
    const centre = first + seat * pitch + 5 * drift;
    const x = side * (centre + (layout.span + 160 - centre) * out);
    const y =
      -HEADROOM -
      crest -
      7 * drift * (1 - drift) -
      Math.min(76, room * 0.46) * out * (1 - out) +
      16 * out;
    view.x = this.x + (x - this.x) * up;
    view.y = this.y + (y - this.y) * up;
    const turn = side * (0.17 * seat - 0.28 + 0.29 * drift);
    const spin = Math.atan2(
      Math.sin(turn - this.angle),
      Math.cos(turn - this.angle),
    );
    view.rotation = this.angle + spin * up + side * 6 * out;
    const fit = Math.min(1.7, band / 80, pitch / 58);
    view.scale.set(this.size + (fit - this.size) * up);
    face.visible = true;
    face.y = -3 * up;
    face.rotation = side * (0.22 - 0.4 * drift - 1.8 * out);
    // A cramped seat carries the ribs under an arm, clear of the live lane.
    bone.position.set(
      -side * (27 - 18 * elbow) * up,
      14 + (21 * elbow - 12) * up + 24 * out,
    );
    bone.rotation = -side * (0.18 + drift * 0.24 + 5 * out);
    this.spill(view, up, drift, out);
    return true;
  }

  /** Hide all droplets on a cut, before another portrait can take the same seat. */
  clear() {
    this.seat = -1;
    for (const drop of this.drops) drop.visible = false;
  }
}
