import { Container, Sprite } from 'pixi.js';
import type { FuryArt } from '../art';
import { FARM_CLOUDS } from '../players/program';
import { millPart } from './sails';

// Each bank holds its own distance to the ridge. Starting x, bottom y,
// width and velocity are fractions of the painting, not screen pixels.
const CLOUDS = [
  [1, 0.558, 0.486, 0.33, 0.0044],
  [1, 0.869, 0.528, 0.459, 0.0064],
  [0, 0.124, 0.508, 0.554, 0.0082],
  [2, 0.33, 0.531, 0.198, 0.0168],
  [3, 0.551, 0.509, 0.255, 0.0132],
] as const;

/** Cumulus behind the mill. A lamb drifts through between the ad plane's appearances. */
export class FarmWinds {
  readonly view = new Container({ label: 'fair winds' });
  private readonly banks: Sprite[];
  private readonly balloon = new Container({ label: 'flying mutton' });
  private readonly carriage = new Container();
  private readonly pilot: Sprite;
  private width = 1;
  private span = 1;
  private top = 0;
  private lane = 1;

  constructor(art: FuryArt) {
    this.banks = CLOUDS.map(([id]) => {
      const tall = id < 2;
      const bank = new Sprite(
        art.frame(
          FARM_CLOUDS,
          (id % 2) * 512,
          tall ? 0 : 336,
          512,
          tall ? 336 : 176,
        ),
      );
      bank.anchor.set(0.5, 1);
      return this.view.addChild(bank);
    });
    const silk = millPart(art, 8, 72, 100);
    this.pilot = millPart(art, 10, 72, 119);
    this.pilot.scale.set(0.26);
    const basket = millPart(art, 9, 72, 12);
    basket.scale.set(0.31);
    this.carriage.y = 31;
    this.carriage.addChild(this.pilot, basket);
    this.balloon.addChild(silk, this.carriage);
    this.view.addChild(this.balloon);
  }

  /** The horizon follows the plate. Wrap horizontally only once the whole cloud has left. */
  fit(width: number, span: number, top: number, lane: number) {
    this.width = width;
    this.span = span;
    this.top = top;
    this.lane = lane;
    this.balloon.scale.set(Math.min(lane / 620, span / 2100));
    for (const [i, bank] of this.banks.entries()) {
      const spec = CLOUDS[i];
      if (!spec) continue;
      const size = (span * spec[3]) / 512;
      bank.scale.set(size, i === 0 ? size * 0.81 : size);
      bank.alpha = i === 0 ? 0.68 : 1;
    }
  }

  /** Continuous drift independent from the pony, the beat and the camera shake. @hot */
  frame(time: number, shift: number) {
    const span = this.span;
    for (let i = 0; i < CLOUDS.length; i++) {
      const spec = CLOUDS[i];
      const bank = this.banks[i];
      if (!spec || !bank) continue;
      const reach = spec[3] * span * 0.5 + 48;
      const period = this.width + 2 * reach;
      const distance =
        (spec[1] - 0.5 + time * spec[4]) * span + this.width / 2 + shift;
      bank.x = distance - Math.floor((distance + reach) / period) * period;
      bank.y =
        this.top + (span * (spec[2] + 0.005 * Math.sin(0.42 * time + i))) / 1.5;
      bank.visible = bank.y > 0;
    }
    this.cross(time);
  }

  private cross(t: number) {
    const phase = t % 20;
    this.balloon.visible = phase < 8;
    if (!this.balloon.visible) return;
    const margin = 62 + 64 * this.balloon.scale.x;
    this.balloon.x = -margin + ((this.width + 2 * margin) * phase) / 8;
    this.balloon.y =
      this.lane *
      (0.545 + 0.091 * Math.sin(phase * 1.7) + 0.022 * Math.sin(t * 3.2));
    this.balloon.rotation = 0.082 * Math.sin(t * 1.7 - 0.7);
    this.carriage.rotation = 0.23 * Math.cos(t * 3.2);
    const peek = Math.sin(t * 2.67);
    // Roll over the planted hoof as the other one clears the wicker.
    const lean = Math.sin(t * 3.2 + 0.6);
    this.pilot.rotation = lean * 0.36;
    this.pilot.y = 10 + peek * 3 - 3.4 * lean * lean;
  }
}
