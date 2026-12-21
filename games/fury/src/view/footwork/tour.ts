import { TableShow } from './table/show';
import { ClinicShow } from './clinic/show';
import { ServiceShow } from './service/show';
import { CircusShow } from './circus/show';
import { PipesShow } from './pipes/show';
import { OfficeShow } from './office/show';
import { VhsShow } from './vhs';
import { InfernoShow } from './inferno/show';
import { EndShow } from './end/show';

/** The nine later troupes share one download starting with the sixth ticket. */
export const TOURING_ACTS = {
  LRRL: TableShow,
  LLRLR: ClinicShow,
  LRLRL: ServiceShow,
  LLRRX: CircusShow,
  LRLLX: PipesShow,
  LLXLL: OfficeShow,
  LLXRR: VhsShow,
  LRXLL: InfernoShow,
  LRXRR: EndShow,
};
