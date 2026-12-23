import { Container, Sprite } from 'pixi.js';
import type { FuryArt } from '../art';

/** A painted prop in mill coordinates, measured on the original 144 px cutout. */
export function millPart(art: FuryArt, cell: number, x = 72, y = 72) {
  const sprite = new Sprite(art.cutout('millworks', cell));
  sprite.anchor.set(x / 144, y / 144);
  return sprite;
}

const TAU = 2 * Math.PI;
const RIDE = Math.PI;
const JUMP = 2.03;
const STEP = 1.95;

/** A chicken keeps trying to eat the grain stuck to a sail. She almost has it. */
export class FlywheelHen {
  readonly view = new Container({ label: 'free range' });
  readonly bird = new Container({ label: 'hen' });
  private readonly wing: Sprite;
  private readonly feather: Sprite;

  constructor(art: FuryArt) {
    const body = millPart(art, 6, 72, 83);
    this.wing = millPart(art, 7, 18, 93);
    this.wing.scale.set(-0.59, 0.59);
    this.wing.position.set(12, 10);
    this.bird.scale.set(0.26);
    this.bird.addChild(body, this.wing);
    this.feather = millPart(art, 11);
    this.feather.scale.set(0.11);
    this.view.addChild(this.bird, this.feather);
  }

  /** The ride and its take-off share the sail's angle and tangential velocity. */
  frame(angle: number, time: number) {
    const phase = ((angle % (2 * TAU)) + 2 * TAU) % (2 * TAU);
    const flight = phase - RIDE;
    const speed = Math.min(
      1,
      Math.max(0, phase - 0.12),
      Math.max(0, 1 - flight / JUMP) * 6,
    );
    this.wing.rotation = -0.32 + (0.64 + Math.sin(time * 32) * 0.85) * speed;
    this.bird.scale.set(0.26);
    if (flight < 0) this.ride(phase);
    else if (flight < JUMP) this.fly(flight / JUMP);
    else this.waddle(flight - JUMP);
    const fall = flight / 3.55;
    this.feather.visible = fall >= 0 && fall < 1;
    if (!this.feather.visible) return;
    this.feather.position.set(
      46 * fall + 11 * Math.sin(14 * fall),
      -90 + 181 * fall - 27 * Math.sin(6 * fall),
    );
    this.feather.rotation = fall * 4.8 + Math.sin(14 * fall);
    this.feather.alpha = Math.min(1, (1 - fall) * 4);
  }

  private ride(phase: number) {
    this.bird.position.set(-94 * Math.sin(phase), 94 * Math.cos(phase));
    this.bird.rotation = phase - 0.12 * Math.sin(phase * 4);
  }

  /** The hen still tries to fly once her perch has gone through the crowd. */
  flap(time: number) {
    this.wing.rotation = 0.25 + 0.94 * Math.sin(34 * time);
  }

  private fly(k: number) {
    this.bird.position.set(
      126 * k * (1.51 - 0.51 * k),
      -94 + 188 * k * k - 29 * Math.sin(Math.PI * k),
    );
    this.bird.rotation = Math.PI * (1 + 3 * k) + 0.22 * Math.sin(k * TAU);
  }

  private waddle(time: number) {
    const k = Math.min(1, Math.max(0, (time - 0.45) / STEP));
    const stop = Math.max(0, time - STEP - 0.45);
    const step = Math.abs(Math.sin(k * 5 * Math.PI));
    const go = Math.min(1, time / 0.4) - Math.min(1, stop / 0.42);
    // Meet the hillside on the belly, then tuck the wing and turn around the eye.
    const drop = Math.min(1, time / 0.2);
    const dip = 4 * drop * (1 - drop);
    const yaw = Math.cos(go * Math.PI);
    const tuck = 1 - yaw * yaw;
    const side = yaw < 0 ? -1 : 1;
    this.bird.position.set(
      126 * (1 - k * k * (3 - 2 * k)),
      94 - step * 5 + 2 * dip,
    );
    this.bird.scale.set(
      side * (0.26 - 0.11 * tuck + 0.039 * dip),
      0.26 - 0.039 * dip,
    );
    this.wing.rotation -= 0.37 * tuck;
    const peck = Math.max(0, Math.sin(stop * 4.1));
    const brace = Math.min(1, (2 * TAU - time - RIDE - JUMP) * 2);
    this.bird.rotation =
      -0.18 * step +
      peck * peck * 0.72 * brace * (1 - tuck) -
      side * 0.36 * tuck;
  }
}
