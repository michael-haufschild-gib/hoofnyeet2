import {
  type Rig,
  type Skin,
  composeSkin,
  compileRig,
} from '../../../../../packages/rig/src/index';
import { HOGBALL } from '../halftime/hogball';
import { SMOG_LAMB } from '../../rigs/players/smog';
import { BROCCOLI, DRUMMER } from '../../rigs/players/supper';
import { BARN } from '../../rigs/barn/company';
import { SWEETS } from '../../rigs/sweets/company';
import { RINGS } from '../../rigs/rings/company';
import { GRIND } from '../../rigs/grind/company';
import { GRAVITY } from '../../rigs/gravity/company';
import { SPIRITS } from '../../rigs/spirits/company';
import { TIDAL } from '../../rigs/tidal/company';
import { CAVES } from '../../rigs/caves/company';
import { GALA } from '../../rigs/gala/company';
import { GUT } from '../../rigs/gut/company';
import { CLOCK } from '../../rigs/clock/company';
import { PORTERS } from '../../rigs/porters/company';
import { FRIENDS } from '../../rigs/friends/company';
import { JACK } from '../../rigs/jack/company';
import { WAKE_PLAYERS } from '../../rigs/wake/company';
import { PIPES } from '../../rigs/pipes/company';
import { SOAPBOX } from '../../rigs/soapbox/company';
import { BANKS, DENTURES, BOWLER, SKITTLE } from '../../rigs/players/prizes';
import { playerRig, type PlayerPlan } from '../../rigs/players/repertory';
import type { ActorId } from '../../sim/content/roster';

/** The cast's motions, authored in the local axes of their own cutouts. */
export const PERFORMERS: Readonly<Partial<Record<ActorId, PlayerPlan>>> = {
  ...BARN,
  ...SWEETS,
  ...RINGS,
  ...GRIND,
  ...GRAVITY,
  ...SPIRITS,
  ...TIDAL,
  ...CAVES,
  ...GALA,
  ...GUT,
  ...CLOCK,
  ...PORTERS,
  ...FRIENDS,
  ...JACK,
  ...PIPES,
  ...SOAPBOX,
  ...WAKE_PLAYERS,
  ...BANKS,
  ...DENTURES,
  gutterBall: BOWLER,
  pulletPin: SKITTLE,
};

interface Booking {
  rig: Rig;
  skin: Skin;
  plan: PlayerPlan;
}

const VARIANTS = {
  hogball: HOGBALL,
  drummer: DRUMMER,
  broccoli: BROCCOLI,
  smog: SMOG_LAMB,
};

/** The same simulation actor can wear another costume for a particular act. */
export type PlayerRole = ActorId | keyof typeof VARIANTS;

const PLANS = { ...PERFORMERS, ...VARIANTS };
const roles = new Map<PlayerRole, Booking>();
const FRAMES = new Set(['0', '1', '2', '3', '4', '5', '6', '7']);

/** Pose memory belongs to each actor. Compiled motion and skin data are shared. */
export function booking(actor: PlayerRole) {
  const known = roles.get(actor);
  if (known) return known;
  const plan = PLANS[actor];
  if (!plan) throw new Error('No routine for ' + actor);
  const rig = compileRig(playerRig(plan), FRAMES);
  if (!rig.ok)
    throw new Error(
      '[AGENT FIX]: ' +
        actor +
        ' cannot take the stage. ' +
        JSON.stringify(rig.error),
    );
  const role = {
    rig: rig.value,
    skin: composeSkin(rig.value, ['default']),
    plan,
  };
  roles.set(actor, role);
  return role;
}
