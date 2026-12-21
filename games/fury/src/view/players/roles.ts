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
import { BOUDOIR } from '../../rigs/spirits/boudoir';
import { BATHROOM } from '../../rigs/tidal/bathroom';
import { HOTTAKES } from '../../rigs/soapbox/hottakes';
import { roadRole } from './booking';
import { BANKS, DENTURES, BOWLER, SKITTLE } from '../../rigs/players/prizes';
import { playerRig, type PlayerPlan } from '../../rigs/players/repertory';
import type { ActorId } from '../../sim/content/roster';

/** The cast's motions, authored in the local axes of their own cutouts. */
const PERFORMERS: Readonly<Partial<Record<ActorId, PlayerPlan>>> = {
  ...BARN,
  ...BOUDOIR,
  ...BATHROOM,
  ...HOTTAKES,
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

/** True stills stay sprites. A puppet must never silently lose its joints on a missed download. */
export function performer(actor: ActorId) {
  return PERFORMERS[actor] ?? roadRole(actor);
}

function variant(actor: PlayerRole): actor is keyof typeof VARIANTS {
  return Object.hasOwn(VARIANTS, actor);
}

const roles = new Map<PlayerRole, Booking>();
const FRAMES = new Set(['0', '1', '2', '3', '4', '5', '6', '7']);

/** Pose memory belongs to each actor. Compiled motion and skin data are shared. */
export function booking(actor: PlayerRole) {
  const known = roles.get(actor);
  if (known) return known;
  const plan = variant(actor) ? VARIANTS[actor] : performer(actor);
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
