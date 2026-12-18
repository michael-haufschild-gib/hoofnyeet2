import { Graphics } from 'pixi.js';

/** Seconds one sweep across the glass takes; the blade goes over and back. */
const SWEEP = 0.4;
/** Seconds the wiper rests before it can be bothered again. */
const REST = 8;
/** How far either side of upright the blade swings, in radians. */
const SWING = 1.2;

/**
 * A windscreen wiper for the camera. When enough gore has built up on the
 * lens it squeaks across, takes the mess with it and squeaks back.
 */
export class Wiper {
  readonly view = new Graphics();
  /** Called as a sweep starts, and again as the blade clears the glass. */
  onSqueak: () => void = () => {};
  onClear: () => void = () => {};
  private age = SWEEP * 2;
  private rested = REST;
  private cleared = true;

  constructor() {
    this.view.visible = false;
  }

  /** Starts a sweep if the glass is filthy and the wiper has had its rest. */
  private wake(mess: number) {
    if (this.age < SWEEP * 2 || this.rested < REST || mess < 2) return;
    this.age = 0;
    this.rested = 0;
    this.cleared = false;
    this.onSqueak();
  }

  /** Swings the blade. `width` and `height` are the playfield's, in pixels. */
  update(dt: number, mess: number, width: number, height: number) {
    this.age += dt;
    this.rested += dt;
    this.wake(mess);
    this.view.visible = this.age < SWEEP * 2;
    if (!this.view.visible) return;
    const k = this.age / SWEEP;
    const there = k < 1 ? k : 2 - k;
    const angle = (there * there * (3 - 2 * there) * 2 - 1) * SWING;
    if (k > 0.5 && !this.cleared) {
      this.cleared = true;
      this.onClear();
    }
    const x = width / 2;
    const y = height + 24;
    const reach = Math.hypot(x, height) * 1.04;
    const tipX = x + Math.sin(angle) * reach;
    const tipY = y - Math.cos(angle) * reach;
    const thick = Math.max(8, width * 0.02);
    this.view
      .clear()
      .moveTo(x, y)
      .lineTo(tipX, tipY)
      .stroke({ color: 0x17131c, width: thick, cap: 'round' })
      .moveTo(x, y)
      .lineTo(tipX, tipY)
      .stroke({ color: 0x4a4452, width: thick * 0.3, cap: 'round' });
  }
}
