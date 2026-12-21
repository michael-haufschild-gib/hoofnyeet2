import type { Texture } from 'pixi.js';
import type { FootCode } from '../../../sim/types/footwork';
import type { Side } from '../../../sim/types/types';
import { CoalShow } from '../coal';
import type { ContactGrid } from '../contact';
import { FinaleStage } from '../end/theatre';
import { DevilledEggs } from './eggs';
import { HotSeat } from './seat';
import { RotisserieClub } from './spit';
import { BuffetFromHell } from './buffet';

/** Dinner in hell. Only the barbecue needs the separate burning and crumbling body rig. */
export class InfernoShow extends FinaleStage {
  private coals: CoalShow | undefined;

  protected override role(code: FootCode) {
    switch (code) {
      case 'LRXLL.LL':
        return new DevilledEggs(this.art);
      case 'LRXLL.RR':
        return new HotSeat(this.art);
      case 'LRXLL.LLR':
        return new RotisserieClub(this.art);
      case 'LRXLL.LRL':
        return new BuffetFromHell(this.art);
      default:
        return null;
    }
  }

  /** The barbecue already projects both lanes in playable-box coordinates. */
  override start(code: FootCode, side: Side, practice = false) {
    if (code !== 'LRXLL.RX') return super.start(code, side, practice);
    this.stop();
    if (!this.coals) {
      this.coals = new CoalShow(this.art);
      this.view.addChild(this.coals.view);
    }
    this.view.position.set(0, 0);
    this.view.scale.set(1);
    this.view.visible = true;
    this.coals.start(side, practice);
  }

  /** A late portrait for any other strike cannot join the wipe. */
  override hit(
    x: number,
    y: number,
    tall: number,
    texture: Texture | undefined,
    strike: number,
  ) {
    if (!this.coals?.view.visible)
      return super.hit(x, y, tall, texture, strike);
    return strike === 0 && this.coals.hit(x, y, tall, texture);
  }

  /** @hot */
  override draw(
    ageSeconds: number,
    width: number,
    height: number,
    grid?: ContactGrid,
  ) {
    if (!this.coals?.view.visible)
      return super.draw(ageSeconds, width, height, grid);
    const live = this.coals.draw(ageSeconds, width, height, grid);
    this.view.visible = live && width > 0 && height > 0;
    return live;
  }

  /** Each stage releases its own portraits on interruption. */
  override stop() {
    this.coals?.stop();
    super.stop();
  }
}
