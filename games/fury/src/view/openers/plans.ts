import type { BossActor } from '../../sim/content/bosses';
import type { HeadlinerPlan } from '../../rigs/headliners/joints';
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

/** The same painted joints drive the entrance and any weapon that borrows the feed hand. */
export const BOSS_PLANS: Readonly<
  Record<Exclude<BossActor, 'baler'>, HeadlinerPlan>
> = {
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
