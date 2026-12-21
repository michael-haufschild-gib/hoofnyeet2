import { Container, type Texture } from 'pixi.js';
import { FOOTWORK } from '../../sim/footwork';
import type { FootCode, FOOT_STARTS } from '../../sim/types/footwork';
import type { Side } from '../../sim/types/types';
import type { FuryArt } from '../art';
import type { ContactGrid } from './contact';
import { CourtShow } from './court/show';
import { TableShow } from './table/show';
import { ClinicShow } from './clinic/show';
import { ServiceShow } from './service/show';
import { CircusShow } from './circus/show';
import { PipesShow } from './pipes/show';
import { OfficeShow } from './office/show';
import { VhsShow } from './vhs';
import { InfernoShow } from './inferno/show';
import { EndShow } from './end/show';

type Family = (typeof FOOT_STARTS)[number];

const PROGRAM = {
  LLRR: CourtShow,
  LRRL: TableShow,
  LLRLR: ClinicShow,
  LRLRL: ServiceShow,
  LLRRX: CircusShow,
  LRLLX: PipesShow,
  LLXLL: OfficeShow,
  LLXRR: VhsShow,
  LRXLL: InfernoShow,
  LRXRR: EndShow,
};
type Production = InstanceType<(typeof PROGRAM)[Family]>;

/** The same performance in play and rehearsal. The earned bill is resident, one troupe is on stage. */
export class FootworkShow {
  readonly view = new Container({ label: 'Power moves', visible: false });
  private readonly art: FuryArt;
  private performance?: Production;
  private family?: Family;

  constructor(art: FuryArt) {
    this.art = art;
  }

  /** True when this set can be used again without rebuilding its props. */
  matches(code: FootCode) {
    return this.family === code.slice(0, code.indexOf('.'));
  }

  /** An incoming performance owns every seat from its first hit, even on a dropped frame. */
  start(code: FootCode, side: Side, practice = false) {
    const figure = FOOTWORK.find((move) => move.code === code);
    if (!figure) throw new Error('Unscored move ' + code);
    if (!this.performance || this.family !== figure.opening) {
      this.retire();
      this.family = figure.opening;
      this.performance = new PROGRAM[figure.opening](this.art);
      this.view.addChild(this.performance.view);
    }
    this.view.visible = true;
    this.performance.start(code, side, practice);
  }

  /** Pass the actual opponent and its last drawn size to its own scheduled strike. */
  hit(
    x: number,
    y: number,
    tall: number,
    texture: Texture | undefined,
    strike: number,
  ) {
    return (
      this.view.visible &&
      this.performance?.hit(x, y, tall, texture, strike) === true
    );
  }

  /** Local show time includes its comic release after the last damaging beat. */
  draw(
    ageSeconds: number,
    width: number,
    height: number,
    press = 0,
    grid?: ContactGrid,
  ): boolean {
    if (!this.performance || !this.view.visible) return false;
    if (this.performance instanceof CourtShow) this.performance.press = press;
    this.view.visible = this.performance.draw(ageSeconds, width, height, grid);
    return this.view.visible;
  }

  /** A pause preserves the score. A new act, exit or retry returns borrowed cast art. */
  stop() {
    this.performance?.stop();
    this.view.visible = false;
  }

  private retire() {
    if (!this.performance) return;
    this.stop();
    this.performance.view.destroy({ children: true, context: true });
    this.performance = undefined;
    this.family = undefined;
  }

  /** The session owns its display objects, FuryArt owns their textures. */
  dispose() {
    this.retire();
    if (!this.view.destroyed) this.view.destroy();
  }
}
