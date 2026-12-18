import { Container, type Texture } from 'pixi.js';
import { ease } from '../../../../../packages/core/src/index';
import { WaterChutes } from './water-chutes';
import { WaterFoam, type WetWorld } from './water-foam';
import { GutFlow } from './water-gut';
import { ReefCurrent } from './water-reef';
import { WaterTube } from './water-tube';

/** A second, moving layer in the painting's own upper-left coordinate system. */
export class Waterworks {
  readonly view = new Container({ label: 'waterworks' });
  private readonly art = new Container();
  private readonly height: number;
  private readonly current?: ReefCurrent;
  private readonly gut?: GutFlow;
  private readonly runoff?: WaterChutes;
  private readonly foam: WaterFoam;
  private readonly tube?: WaterTube;

  constructor(realm: WetWorld, picture: Texture, lifering?: Texture) {
    const width = realm === 'afterlife' ? 1536 : 1368;
    this.height = (width * 2) / 3;
    const panel = { picture, width, height: this.height };
    this.view.addChild(this.art);
    this.art.scale.set(picture.width / width, picture.height / this.height);
    if (realm === 'reef') {
      this.current = new ReefCurrent(panel);
      this.art.addChild(this.current.patches, this.current.flags);
    } else {
      this.runoff = new WaterChutes(panel, realm);
      this.art.addChild(this.runoff.spindrift, this.runoff.mesh);
    }
    if (realm === 'gut') {
      this.gut = new GutFlow(panel);
      this.art.addChild(this.gut.lining, this.gut.drops);
    }
    this.foam = new WaterFoam(panel, realm);
    this.art.addChild(this.foam.mesh);
    if (realm === 'afterlife' && lifering) {
      this.tube = new WaterTube(panel, lifering);
      this.art.addChild(this.tube.rider, this.tube.crown);
    }
  }

  /** Repainting any material during the world's dissolve would expose a hard patch.
   * cutoff is the top of the fighting lane as a fraction of the painting's height.
   * @hot
   */
  frame(time: number, tier: number, cutoff: number, fadeDuration: number) {
    const lane = cutoff * this.height;
    this.art.visible = time >= fadeDuration;
    if (!this.art.visible) return;
    this.art.alpha = fadeDuration
      ? ease.smoothstep((time - fadeDuration) / 0.3)
      : 1;
    this.current?.frame(time, lane);
    this.runoff?.frame(time, tier, lane);
    this.gut?.frame(time, lane);
    this.foam.frame(time, lane);
    this.tube?.frame(Math.max(0, time - fadeDuration), lane);
  }
}
