import type { MidwaySheet } from '../midway/pages';
import { CuckooBrood } from './clock';
import { NestingCourt } from './crypt';
import { GildedParole } from './gilded';
import { WidowsGrill } from './grill';
import { CretaceousChick } from './missing-link';
import { NoonDuel } from './noon';
import { LabourWard } from './nursery';
import type { FinaleLevel } from './pages';
import { PearlSolo } from './shell';

/** Backstage mechanisms for the last four stops of each return trip. */
export function finaleMechanism(level: FinaleLevel, parts: MidwaySheet) {
  switch (level) {
    case 21:
      return new WidowsGrill(parts);
    case 22:
      return new GildedParole(parts);
    case 23:
      return new NestingCourt(parts);
    case 24:
      return new NoonDuel(parts);
    case 33:
      return new CretaceousChick(parts);
    case 34:
      return new PearlSolo(parts);
    case 35:
      return new LabourWard(parts);
    case 36:
      return new CuckooBrood(parts);
  }
}
