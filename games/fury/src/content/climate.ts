import type { Enemy } from '../sim/types/types';

/** Shellac Falls casts its usual principal as the weather. A visiting Sun keeps the throne. */
export const CLIMATE = {
  level: 26,
  actor: 'sugar',
  name: 'CLIMATE CHANGE',
} as const;

/** Both the shooter and its round belong to this venue. The late Baron visits the next one in candy. */
export function climateRole(level: number, actor: Enemy['actor']) {
  return (
    level === CLIMATE.level &&
    (actor === CLIMATE.actor || actor === 'boiledOrb')
  );
}
