import type { FootCode } from '../../../sim/types/footwork';
import { FinaleStage } from '../end/theatre';
import { PlungerGames } from './plunger';
import { BogStandard } from './trap';
import { BidetOfReckoning } from './bidet';
import { StoolPigeon } from './pigeon';
import { SepticTank } from './tank';

/** Porcelain thunder runs on the same score and mirrored camera in Practice and on stage. */
export class PipesShow extends FinaleStage {
  protected override role(code: FootCode) {
    switch (code) {
      case 'LRLLX.LL':
        return new PlungerGames(this.art);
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
}
