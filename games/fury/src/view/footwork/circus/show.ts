import type { FuryArt } from '../../art';
import { StuntReel } from '../videotape/reel';
import { BalancingAct } from './seal';
import { BloodBalloon } from './balloons';
import { BigTopless } from './wax';
import { KnifeInsurance } from './knives';
import { HumanCannonbill } from './cannon';

/** Five circus casualties, using the same indexed stage in practice and in combat. */
export class CircusShow extends StuntReel {
  constructor(art: FuryArt) {
    super(art, {
      'LLRRX.LL': new BalancingAct(art),
      'LLRRX.RR': new BloodBalloon(art),
      'LLRRX.LLR': new BigTopless(art),
      'LLRRX.LRL': new KnifeInsurance(art),
      'LLRRX.RX': new HumanCannonbill(art),
    });
    this.view.label = 'Circus casualties';
  }
}
