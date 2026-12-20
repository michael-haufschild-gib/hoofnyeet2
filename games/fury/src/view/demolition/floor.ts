import { Container, Graphics, Sprite, type Texture } from 'pixi.js';
import { ease } from '../../../../../packages/core/src/index';
import { demolitionResult } from '../../sim/demolition';
import type { Demolition, DemolitionTarget } from '../../sim/types/demolition';
import type { Layout } from '../stage';
import { fitWord } from '../controls/keycap';
import { ringLettering } from '../controls/print';

const PAYOFF: Record<DemolitionTarget, string> = {
  trabant: 'RESALE VALUE DOUBLED',
  challenger: 'DUCK IN ORBIT',
  orphanage: '8 KIDS. 8 CHUTES.',
  box: 'DREAMS DENIED',
  binder: '100% REDACTED',
  moon: 'ONE GIANT DUMP',
  planet: 'HAMSTER SURVIVED',
  cabinet: 'INSERT HORSE',
};

function caption(round: Readonly<Demolition>) {
  const mode = demolitionResult(round);
  if (mode === 'playing') return 'FOLLOW THE ×2';
  if (mode === 'wrecked') return PAYOFF[round.target];
  return round.damage ? "THAT'LL BUFF OUT" : 'MINT CONDITION';
}

function lamp() {
  return new Graphics()
    .poly([-0.027, 0, 0.027, 0, 0.24, 1, -0.24, 1])
    .fill({ color: 0xffeaa5, alpha: 0.19 });
}

function apron(
  plate: Graphics,
  w: number,
  h: number,
  y: number,
  scale: number,
  play: number,
) {
  const lip = Math.max(1, 18 * scale);
  const rim = y + lip;
  const edge = 0x210e25;
  plate
    .clear()
    .rect(0, y - 24 * scale, w, h - y + 24 * scale)
    .fill(0x2c162e)
    .rect(0, y - 24 * scale, w, 42 * scale)
    .fill(0xad4a45)
    .rect(0, y - 24 * scale, w, 4 * scale)
    .fill(0xff9456);
  for (let i = -7; i <= 7; i++) {
    const at = w * 0.5 + i * w * 0.09;
    plate
      .moveTo(at, y - 20 * scale)
      .lineTo(at + (at - w * 0.5) * 0.14, rim)
      .stroke({ width: 2 * scale, color: 0x733039 });
  }
  plate
    .rect(0, rim, w, lip * 1.2)
    .fill(edge)
    .rect(0, rim, w, lip * 0.17)
    .fill(0xffcc5f);
  for (let x = -lip; x < w; x += lip * 2) {
    plate
      .poly([
        x,
        rim + lip * 0.25,
        x + lip,
        rim + lip * 0.25,
        x + lip * 0.38,
        rim + lip,
        x - lip * 0.62,
        rim + lip,
      ])
      .fill(0xe78542);
  }
  plate.rect(0, play, w, h - play).fill(edge);
}

/** The outgoing arena becomes the backdrop while the lamps settle on the bonus lot. */
export class ScrapFloor {
  readonly view = new Container({ label: 'bonus house' });
  private readonly sky;
  private readonly left = lamp();
  private readonly right = lamp();
  private readonly deck = new Graphics();
  private readonly seal = ringLettering(36);
  private angle = 0;
  private lip = 0;
  watchTop = 0;

  constructor(texture: Texture) {
    const sky = new Sprite(texture);
    sky.tint = 0x895777;
    sky.anchor.set(0.5);
    this.sky = sky;
    this.seal.label = 'yard call';
    this.seal.tint = 0xffce50;
    this.view.addChild(sky, this.left, this.right, this.deck, this.seal);
  }

  fit(layout: Layout, roof: number, room: Container, lift: number) {
    const { safe, width, height, play, pads } = layout;
    const span = width - safe.left - safe.right;
    const cx = safe.left + span / 2;
    const portrait = height > width;
    const bottom = portrait
      ? Math.min(pads.L.y, play) - 26 * layout.ui
      : pads.L.y;
    const space = bottom - roof;
    // Keep the stage still from the first blow through the highest jump.
    const clearance = Math.max(300, lift + 144);
    const depth = clearance + (portrait ? 42 : 53);
    const scale = Math.max(0.01, Math.min((span - 16) / 635, space / depth));
    const ground =
      roof + clearance * scale + Math.max(0, space - depth * scale) * 0.62;
    room.position.set(cx, ground);
    room.scale.set(scale);
    this.sky.position.set(width / 2, ground / 2);
    this.sky.scale.set(
      Math.max(
        width / this.sky.texture.width,
        ground / this.sky.texture.height,
      ),
    );
    const rise = ground + 6;
    const offset = Math.min(span * 0.39, rise * 0.68);
    this.angle = Math.atan2(offset, rise);
    const reach = Math.hypot(offset, rise);
    for (const lamp of [this.left, this.right]) {
      lamp.position.set(cx + (lamp === this.left ? -offset : offset), -6);
      lamp.scale.set(940 * scale, reach * 1.07);
    }
    apron(this.deck, width, height, ground, scale, play);
    this.lip = ground + 42 * scale;
    const buttons = Math.min(play, pads.L.y);
    this.seal.visible = buttons - this.lip > 24 * layout.ui;
    // On short stages the stopped clock can also take the unused apron.
    this.watchTop = this.seal.visible ? buttons : ground + 21 * scale;
    this.seal.text = '';
  }

  private call(layout: Layout, round: Readonly<Demolition>) {
    const text = caption(round);
    if (this.seal.text === text) return;
    const { pads, board, play, width, safe, ui } = layout;
    const bottom = Math.min(play, pads.L.y);
    const space = bottom - this.lip;
    this.seal.text = text;
    if (!this.seal.visible) return;
    fitWord(
      this.seal,
      (width + safe.left - safe.right) / 2,
      (this.lip + bottom) / 2,
      Math.min(width - safe.left - safe.right - 24, 352 * ui),
      Math.min(32 * ui, space * 0.62),
      board.density,
    );
  }

  /** Short screens project the joke on the prize ribbon instead of under the wreck. */
  get displacedCaption() {
    return this.seal.visible ? null : this.seal.text;
  }

  draw(t: number, layout: Layout, round: Readonly<Demolition>) {
    this.call(layout, round);
    this.seal.renderable = round.ticks > 0;
    const pan =
      this.angle * (1 - Math.cos(Math.PI * ease.linear(t / 0.4))) * 0.5;
    this.left.rotation = -pan;
    this.right.rotation = pan;
  }
}
