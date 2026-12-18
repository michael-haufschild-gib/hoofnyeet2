import { Container, Graphics, Sprite, Text } from 'pixi.js';
import type { FuryArt } from '../art';
import { DISPLAY_FONT } from '../popups';
import type { Layout } from '../stage';

/** What the banner behind the plane says. Nobody is buying. */
const ADS = [
  'YOUR AD HERE',
  'EAT AT THE GLUE FACTORY',
  'HI MOM',
  'MARRY ME, BRENDA',
  'FREE ORGANS (USED)',
  'HORSE LAWYER: 555-NEIGH',
  'PLEASE STOP',
  'THIS IS FINE',
  'GEESE: ASK YOUR DOCTOR',
  'LOST: ONE SPLEEN',
  'BRENDA SAID NO',
];
/** Seconds between one plane leaving and the next turning up. */
const QUIET = 17;
/** Seconds a crossing takes. */
const CROSSING = 12;
/** The banner's pilot shares a sheet with some worlds' fighters. */
export const BANNER_PILOT = 'pelican';
const INK = 0x1c0a14;

/**
 * A pelican towing an advertising banner across the sky, far behind the
 * fight. It is in screen pixels and has nothing to do with anything.
 */
export class Flyby {
  readonly view = new Container();
  private readonly art: FuryArt;
  private readonly roll: () => number;
  private readonly plane = new Sprite();
  private readonly cloth = new Graphics();
  private readonly words = new Text({
    text: '',
    style: { fontFamily: DISPLAY_FONT, fontSize: 16, fill: INK },
    resolution: 2,
  });
  private wait = 7;
  /** 0..1 across the sky, or less than nought while there is no plane. */
  private across = -1;
  private dir = 1;

  constructor(art: FuryArt, roll: () => number) {
    this.art = art;
    this.roll = roll;
    this.plane.anchor.set(0.5);
    this.words.anchor.set(0.5);
    this.view.addChild(this.cloth, this.words, this.plane);
    this.view.visible = false;
  }

  private takeOff() {
    const texture = this.art.actor(BANNER_PILOT);
    if (texture.width <= 1) return;
    this.plane.texture = texture;
    this.words.text = ADS[Math.floor(this.roll() * ADS.length)] ?? 'HI MOM';
    this.dir = this.roll() < 0.5 ? -1 : 1;
    this.across = 0;
    const wide = this.words.width + 22;
    this.cloth
      .clear()
      .moveTo(-wide / 2 - 34, 0)
      .lineTo(-wide / 2, 0)
      .stroke({ color: INK, width: 2 })
      .roundRect(-wide / 2, -15, wide, 30, 4)
      .fill(0xfff3d6)
      .roundRect(-wide / 2, -15, wide, 30, 4)
      .stroke({ color: INK, width: 3 });
  }

  /** Flies the plane, or waits for the next one. */
  update(dt: number, time: number, layout: Layout) {
    if (this.across < 0) {
      this.wait -= dt;
      if (this.wait <= 0) this.takeOff();
      this.view.visible = this.across >= 0;
      if (!this.view.visible) return;
    }
    this.across += dt / CROSSING;
    const { flightScale: unit, flightY } = layout.sky;
    const wide = (this.words.width + 22) * unit;
    const span = layout.width + wide * 2 + 160 * unit;
    const lead = -wide - 80 * unit + this.across * span;
    const x = this.dir > 0 ? lead : layout.width - lead;
    const y = flightY + Math.sin(time * 1.1) * 6 * unit;
    this.view.visible = true;
    this.view.scale.set(unit);
    this.view.position.set(x, y);
    this.plane.setSize(
      (48 * this.plane.texture.width) / Math.max(1, this.plane.texture.height),
      48,
    );
    this.plane.scale.x = Math.abs(this.plane.scale.x) * -this.dir;
    const tow = -this.dir * (this.words.width / 2 + 62);
    this.cloth.position.set(tow, Math.sin(time * 2.3) * 2);
    this.cloth.scale.x = -this.dir;
    this.words.position.set(tow, this.cloth.y);
    if (this.across < 1) return;
    this.across = -1;
    this.wait = QUIET + this.roll() * 10;
  }
}
