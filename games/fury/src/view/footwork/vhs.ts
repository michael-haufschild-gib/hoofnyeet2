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
  private readonly films: StuntReel;
  private readonly gunner: GunnerShow;

  constructor(art: FuryArt) {
    this.films = new StuntReel(art, {
      'LLXRR.LL': new StuntDouble(art),
      'LLXRR.RR': new ExplodingBarrels(art),
      'LLXRR.LLR': new DirectorsCut(art),
      'LLXRR.LRL': new FinalGirl(art),
    });
    this.gunner = new GunnerShow(art);
    this.view.addChild(this.films.view, this.gunner.view);
  }

  /** A tape change can cut off the previous film before its final frame. */
  start(code: FootCode, side: Side, practice = false) {
    if (code === 'LLXRR.RX') {
      this.films.stop();
      this.gunner.start(side, practice);
    } else {
      this.gunner.stop();
      this.films.start(code, side, practice);
    }
    this.view.visible = this.films.view.visible || this.gunner.view.visible;
  }

  /** Keep a missed target in its own slot. */
  hit(
    x: number,
    y: number,
    tall: number,
    texture: Texture | undefined,
    strike: number,
  ) {
    if (this.gunner.view.visible) this.gunner.hit(x, y, tall, texture, strike);
    else this.films.hit(x, y, tall, texture, strike);
  }

  /** Both players project the same stage in CSS pixels. */
  draw(age: number, width: number, height: number, grid?: ContactGrid) {
    this.view.visible = this.gunner.view.visible
      ? this.gunner.draw(age, width, height, grid)
      : this.films.draw(age, width, height, grid);
    return this.view.visible;
  }

  /** The parent theatre owns display lifetime. Neither film retains a previous victim. */
  stop() {
    this.gunner.stop();
    this.films.stop();
    this.view.visible = false;
  }
}
