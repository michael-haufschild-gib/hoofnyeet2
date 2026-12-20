import type { FootCode } from '../../../sim/types/footwork';
import type { FuryArt } from '../../art';
import { ScoredShow } from '../scored';
import { Docket } from './docket';
import { bootOfJustice } from './boot';
import { summons, benchPress } from './bench';
import { hungJury, pleaBaguette } from './jury';

/** A travelling court with a remarkably consistent conviction rate. */
export class CourtShow extends ScoredShow<Docket> {
  press = 0;

  constructor(art: FuryArt) {
    super(new Docket(art));
  }
  protected pose(code: FootCode, tick: number) {
    switch (code) {
      case 'LLRR.LL':
        return summons(this.set, tick);
      case 'LLRR.RR':
        return benchPress(this.set, tick);
      case 'LLRR.LLR':
        return bootOfJustice(this.set, tick, this.press);
      case 'LLRR.LRL':
        return hungJury(this.set, tick);
      case 'LLRR.RX':
        return pleaBaguette(this.set, tick);
    }
  }
}
