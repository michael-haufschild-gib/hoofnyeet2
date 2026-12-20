import type { FootCode } from '../../../sim/types/footwork';
import { FinaleStage } from './theatre';
import { LunarConkers } from './moons';
import { GalacticGolf } from './golf';
import { CretaceousVolley } from './meteor';
import { CosmicEgg } from './egg';
import { FactoryReset } from './factory';

/** End of Everything. Stage the same five acts on the live camera and the Practice board. */
export class EndShow extends FinaleStage {
  protected override role(code: FootCode) {
    switch (code) {
      case 'LRXRR.LL':
        return new LunarConkers(this.art);
      case 'LRXRR.RR':
        return new GalacticGolf(this.art);
      case 'LRXRR.LLR':
        return new CretaceousVolley(this.art);
      case 'LRXRR.LRL':
        return new CosmicEgg(this.art);
      case 'LRXRR.RX':
        return new FactoryReset(this.art);
      default:
        return null;
    }
  }
}
