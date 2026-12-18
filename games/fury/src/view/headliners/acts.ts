import {
  compileRig,
  composeSkin,
  type Rig,
  type Skin,
} from '../../../../../packages/rig/src/index';
import { headlinerRig, type HeadlinerPlan } from '../../rigs/headliners/joints';
import { THRESHER } from '../../rigs/headliners/combine';
import { SWEET_TOOTH } from '../../rigs/headliners/jawbreaker';
import { PIANOMANCER } from '../../rigs/headliners/piano';
import { BARRISTER } from '../../rigs/headliners/judge';
import { MOTHERSHIP } from '../../rigs/headliners/saucer';
import { LIFE_GUARD } from '../../rigs/headliners/lifeguard';
import { BIDET } from '../../rigs/headliners/bidet';
import { ROAST } from '../../rigs/headliners/turkey';
import { TUSKS } from '../../rigs/headliners/truffle';
import { SINGER } from '../../rigs/headliners/diva';
import { BISHOP } from '../../rigs/headliners/pontiff';
import { ALARM } from '../../rigs/headliners/bird';
import { BREAKFAST } from '../../rigs/headliners/breakfast';
import { MATINEE } from '../../rigs/matinee/acts';
import { MIDNIGHT } from '../../rigs/midnight/index';
import type { BossActor } from '../../sim/content/bosses';
import type { Side } from '../../sim/types/types';

const PLANS: Readonly<Record<BossActor, HeadlinerPlan>> = {
  baler: THRESHER,
  jaws: SWEET_TOOTH,
  piano: PIANOMANCER,
  officeGoose: BARRISTER,
  mothership: MOTHERSHIP,
  reaper: LIFE_GUARD,
  lobster: BIDET,
  turkey: ROAST,
  boar: TUSKS,
  diva: SINGER,
  appendix: BISHOP,
  cuckoo: ALARM,
  sun: BREAKFAST,
  ...MATINEE,
  ...MIDNIGHT,
};
const FRAMES = new Set(['0', '1', '2', '3', '4', '5']);
const BOOK = new Map<
  BossActor,
  { rig: Rig; skin: Skin; front: Side; period: number }
>();

/** One immutable rig and skin per performer, compiled on the first booking. */
export function headlinerAct(actor: BossActor) {
  const plan = PLANS[actor];
  const cached = BOOK.get(actor);
  if (cached) return cached;
  const rig = compileRig(headlinerRig(plan), FRAMES);
  if (!rig.ok)
    throw new Error(
      '[AGENT FIX]: invalid act for ' + actor + ' ' + JSON.stringify(rig.error),
    );
  const made = {
    rig: rig.value,
    skin: composeSkin(rig.value, ['default']),
    front: plan.front,
    period: plan.period,
  };
  BOOK.set(actor, made);
  return made;
}
