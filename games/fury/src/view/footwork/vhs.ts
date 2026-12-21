import { Container, type Texture } from 'pixi.js';
import type { FootCode } from '../../sim/types/footwork';
import type { Side } from '../../sim/types/types';
import type { FuryArt } from '../art';
import type { ContactGrid } from './contact';
import { GunnerShow } from './gunner';
import { ExplodingBarrels } from './videotape/barrels';
import { DirectorsCut } from './videotape/cut';
import { StuntDouble } from './videotape/double';
import { FinalGirl } from './videotape/ewe';
import { StuntReel } from './videotape/reel';

/** Straight to VHS. Four prop films and the six-shot bandolier rig. */
export class VhsShow {
  readonly view = new Container({ label: 'Straight to VHS', visible: false });
  private readonly art: FuryArt;
  private films?: StuntReel;
  private gunner?: GunnerShow;

  constructor(art: FuryArt) {
    this.art = art;
  }

  private get playing() {
    if (this.gunner?.view.visible) return this.gunner;
    return this.films?.view.visible ? this.films : undefined;
  }

  /** Both sheets are resident. Build only the requested stage, before even a same-tick hit. */
  start(code: FootCode, side: Side, practice = false) {
    if (code === 'LLXRR.RX') {
      this.films?.stop();
      if (!this.gunner) {
        this.gunner = new GunnerShow(this.art);
        this.view.addChild(this.gunner.view);
      }
      this.gunner.start(side, practice);
    } else {
      this.gunner?.stop();
      if (!this.films) {
        const { art } = this;
        this.films = new StuntReel(art, {
          'LLXRR.LL': new StuntDouble(art),
          'LLXRR.RR': new ExplodingBarrels(art),
          'LLXRR.LLR': new DirectorsCut(art),
          'LLXRR.LRL': new FinalGirl(art),
        });
        this.view.addChildAt(this.films.view, 0);
      }
      this.films.start(code, side, practice);
    }
    this.view.visible = this.playing !== undefined;
  }

  /** Keep a missed target in its own slot. */
  hit(
    x: number,
    y: number,
    tall: number,
    texture: Texture | undefined,
    strike: number,
  ) {
    return this.playing?.hit(x, y, tall, texture, strike) ?? false;
  }

  /** Both players project the same stage in CSS pixels. */
  draw(age: number, width: number, height: number, grid?: ContactGrid) {
    this.view.visible = this.playing?.draw(age, width, height, grid) ?? false;
    return this.view.visible;
  }

  /** The parent theatre owns display lifetime. Neither film retains a previous victim. */
  stop() {
    this.playing?.stop();
    this.view.visible = false;
  }
}
