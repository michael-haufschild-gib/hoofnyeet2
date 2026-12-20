import type { FootCode } from '../../../sim/types/footwork';
import type { FuryArt } from '../../art';
import { ScoredShow } from '../scored';
import { Office } from './desk';
import { jobVacancy, termsAndConditions } from './paper';
import { cloudStorage, motherboard } from './servers';
import { captchaBeef } from './puzzle';

/** Automation, receipts, server lifts, discipline and the final bovine test. */
export class OfficeShow extends ScoredShow<Office> {
  constructor(art: FuryArt) {
    super(new Office(art));
  }
  protected pose(code: FootCode, tick: number) {
    switch (code) {
      case 'LLXLL.LL':
        jobVacancy(this.set, tick);
        break;
      case 'LLXLL.RR':
        termsAndConditions(this.set, tick);
        break;
      case 'LLXLL.LLR':
        cloudStorage(this.set, tick);
        break;
      case 'LLXLL.LRL':
        motherboard(this.set, tick);
        break;
      case 'LLXLL.RX':
        captchaBeef(this.set, tick);
        break;
    }
  }
}
