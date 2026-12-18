import { Graphics, Sprite } from 'pixi.js';
import type { PonyFace } from '../../rigs/pony';
import type { FuryArt } from '../art';

const INK = 0x240f25;

/** The notched ticket behind the stop number. */
export function levelTicket(ticket: Graphics, width: number) {
  ticket
    .clear()
    .moveTo(0, -11)
    .lineTo(width, -11)
    .lineTo(width - 5, 0)
    .lineTo(width, 11)
    .lineTo(0, 11)
    .lineTo(0, 4)
    .arc(0, 0, 4, Math.PI / 2, -Math.PI / 2, true)
    .closePath()
    .fill(0xffd24e)
    .stroke({ color: INK, width: 3, join: 'round' })
    .poly([1.5, 6, width - 4, 6, width - 2, 9.5, 1.5, 9.5])
    .fill(0xff9d29)
    .poly([1.5, -9.5, width - 2, -9.5, width - 3, -7.5, 1.5, -7.5])
    .fill(0xfff1ad);
}

/** A die-struck horseshoe inside the coin. The dot glyph owns the advance. */
export function luckyCoin() {
  return new Graphics()
    .circle(0, 0, 11)
    .fill(0xffce30)
    .stroke({ color: INK, width: 2.6 })
    .arc(0, 0, 9.2, 0.1, 2.4)
    .stroke({ color: 0xe36812, width: 2.3, cap: 'round' })
    .arc(0, 0, 9, 3.58, 4.85)
    .stroke({ color: 0xfff4a6, width: 2, cap: 'round' })
    .moveTo(-4, -4)
    .quadraticCurveTo(-7, 4.6, 0, 4.6)
    .quadraticCurveTo(7, 4.6, 4, -4)
    .stroke({ color: 0x9c3c0c, width: 3.4, cap: 'square' });
}

/** The pony goes from smug to rabid as the RAGE bar fills. */
export class RagePortrait extends Sprite {
  private readonly art: FuryArt;
  private expression: PonyFace = 'smirk';
  private level = 1;
  private toss = 0;

  constructor(art: FuryArt) {
    super(art.face('smirk'));
    this.art = art;
    this.anchor.set(0.5);
  }

  /** The pose reports temper only. Wounds stay on the screen edges. */
  update(fill: number, raging: boolean, dt: number) {
    if (fill > this.level && !raging) this.toss = 1;
    this.level = fill;
    this.toss = Math.max(0, this.toss - dt * 4.6);
    this.rotation = this.toss * Math.sin(this.toss * Math.PI * 2) * 0.41;
    const expression = raging
      ? 'roar'
      : fill >= 0.75
        ? 'strain'
        : fill >= 0.38
          ? 'feral'
          : 'smirk';
    if (this.expression === expression) return;
    this.expression = expression;
    this.texture = this.art.face(expression);
  }
}
