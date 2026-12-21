import type { Texture } from 'pixi.js';
import type { FootCode } from '../../../sim/types/footwork';
import { FinaleStage } from '../end/theatre';
import { PlungerGames } from './plunger';
import { BogStandard } from './trap';
import { BidetOfReckoning } from './bidet';
import { StoolPigeon } from './pigeon';
import { SepticTank } from './tank';

/** Porcelain thunder runs on the same score and mirrored camera in Practice and on stage. */
export class PipesShow extends FinaleStage {
  private plunger?: PlungerGames;

  protected override role(code: FootCode) {
    switch (code) {
      case 'LRLLX.LL':
        this.plunger = new PlungerGames(this.art);
        return this.plunger;
      case 'LRLLX.RR':
        return new BogStandard(this.art);
      case 'LRLLX.LLR':
        return new BidetOfReckoning(this.art);
      case 'LRLLX.LRL':
        return new StoolPigeon(this.art);
      case 'LRLLX.RX':
        return new SepticTank(this.art);
      default:
        return null;
    }
  }

  /** Only the first fallen target stays in the rubber seal beyond the usual launch. */
  override hit(
    x: number,
    y: number,
    tall: number,
    texture: Texture | undefined,
    strike: number,
  ) {
    const booked = super.hit(x, y, tall, texture, strike);
    if (booked && strike === 0 && texture && this.plunger?.view.visible)
      this.plunger.borrow(texture);
    return booked;
  }

  /** Release the long-held guest on any cut, including another plunger command. */
  override stop() {
    this.plunger?.vacate();
    super.stop();
  }
}
