import type { Container } from 'pixi.js';
import type { BossActor } from '../../sim/content/bosses';
import type { FuryArt } from '../art';
import { Grinder } from './grinder';
import { bookedBosses } from './booking';

/** Host or guest, a headliner carries the same victim on every tour. */
export function openingAct(
  actor: BossActor,
  rig: Container,
  art: FuryArt,
  smog: boolean,
) {
  if (smog) return bookedBosses().climate(rig, art, true);
  return actor === 'baler'
    ? new Grinder(rig, art)
    : bookedBosses().entrances[actor](rig, art);
}
