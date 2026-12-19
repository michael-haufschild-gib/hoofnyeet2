import type { GadgetId } from '../sim/types/perk-ids';

const MACHINE: Record<GadgetId, number> = {
  honk: 0,
  coil: 1,
  beans: 2,
  fridge: 3,
  frog: 4,
  cod: 5,
  sheepish: 6,
};

/** The ticket, gear drawer and rider share one plate. Each pair of rows ends with a pilot. */
export function promotionCell(id: GadgetId, level: number) {
  return MACHINE[id] + (level >= 3 ? 8 : 0);
}
