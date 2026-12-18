import { Container, type Texture } from 'pixi.js';
import { ease } from '../../../../../../packages/core/src/index';
import { CandyFactory } from './candy';
import { JurassicCrater } from './jurassic';
import { VolcanoOpera } from './opera';

type VentScene = 'candy' | 'jurassic' | 'opera';

/** Pressure moves from jaw, snout or organ to vent in the original painting. */
export class Vents {
  readonly view = new Container({ label: 'vents' });
  private readonly act: CandyFactory | JurassicCrater | VolcanoOpera;
  private readonly height: number;

  constructor(scene: VentScene, picture: Texture) {
    const width = scene === 'candy' ? 1536 : 1368;
    this.height = (width * 2) / 3;
    const art = { picture, width, height: this.height };
    this.view.scale.set(picture.width / width, picture.height / this.height);
    if (scene === 'candy') this.act = new CandyFactory(this.view, art);
    else if (scene === 'jurassic')
      this.act = new JurassicCrater(this.view, art);
    else this.act = new VolcanoOpera(this.view, art);
  }

  /** Only move paint once the original is opaque. Otherwise every extra patch
   * would draw a hard rectangle at partial opacity during travel.
   * @hot
   */
  frame(time: number, _tier: number, cutoff: number, fadeDuration: number) {
    const t = time - fadeDuration;
    this.view.visible = t >= 0;
    if (t < 0) return;
    this.view.alpha = fadeDuration > 0 ? ease.smoothstep(t / 0.26) : 1;
    this.act.frame(t, cutoff * this.height);
  }
}
