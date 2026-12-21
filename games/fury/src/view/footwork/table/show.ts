import type { FootCode } from '../../../sim/types/footwork';
import type { FuryArt } from '../../art';
import { ScoredShow } from '../scored';
import { Kitchen } from './kitchen';
import { meatCute, eggsecution } from './breakfast';
import { fondueProcess } from './lunch';
import { guacamolar } from './dental';
import { duckPress } from './press';

/** Five Farm to Table performances. All motion, including the flock, follows the command clock. */
export class TableShow extends ScoredShow<Kitchen> {
  constructor(art: FuryArt) {
    super(new Kitchen(art));
  }

  protected pose(code: FootCode, tick: number) {
    switch (code) {
      case 'LRRL.LL':
        meatCute(this.set, tick);
        break;
      case 'LRRL.RR':
        eggsecution(this.set, tick);
        break;
      case 'LRRL.LLR':
        fondueProcess(this.set, tick);
        break;
      case 'LRRL.LRL':
        guacamolar(this.set, tick);
        break;
      case 'LRRL.RX':
        duckPress(this.set, tick);
        break;
    }
  }
}
