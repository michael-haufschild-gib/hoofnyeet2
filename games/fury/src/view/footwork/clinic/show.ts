import type { FootCode } from '../../../sim/types/footwork';
import type { FuryArt } from '../../art';
import { ScoredShow } from '../scored';
import { Clinic } from './ward';
import { rootCanal, spareParts } from './surgery';
import { cattleScan } from './radiology';
import { bedpanAlley, heartRodeo } from './sports';

/** Extraction, auction, X-ray, bowling and rodeo share one scored operating theatre. */
export class ClinicShow extends ScoredShow<Clinic> {
  constructor(art: FuryArt) {
    super(new Clinic(art));
  }
  protected pose(code: FootCode, tick: number) {
    switch (code) {
      case 'LLRLR.LL':
        rootCanal(this.set, tick);
        break;
      case 'LLRLR.RR':
        spareParts(this.set, tick);
        break;
      case 'LLRLR.LLR':
        cattleScan(this.set, tick);
        break;
      case 'LLRLR.LRL':
        bedpanAlley(this.set, tick);
        break;
      case 'LLRLR.RX':
        heartRodeo(this.set, tick);
        break;
    }
  }
}
