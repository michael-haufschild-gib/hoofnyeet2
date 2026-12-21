import type { FootCode } from '../../../sim/types/footwork';
import type { FuryArt } from '../../art';
import { ScoredShow } from '../scored';
import { Chapel } from './chapel';
import { exorcism } from './bike';
import { baptism } from './baptism';
import { organDonor, choirPractice } from './cantata';
import { lastSupper } from './supper';

/** A short sermon, with a new instrument of salvation on each ending. */
export class ServiceShow extends ScoredShow<Chapel> {
  constructor(art: FuryArt) {
    super(new Chapel(art));
  }
  protected pose(code: FootCode, tick: number) {
    switch (code) {
      case 'LRLRL.LL':
        return organDonor(this.set, tick);
      case 'LRLRL.RR':
        return choirPractice(this.set, tick);
      case 'LRLRL.LLR':
        return baptism(this.set, tick);
      case 'LRLRL.LRL':
        return exorcism(this.set, tick);
      case 'LRLRL.RX':
        return lastSupper(this.set, tick);
    }
  }
}
