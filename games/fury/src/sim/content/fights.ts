import { hasAct, type BossActor } from './bosses';
import type { BossRole } from './realms';
import type { ActorId } from './roster';
import type { BossBout } from '../types/fight';
import type { FuryState } from '../types/types';

type Opening = Exclude<BossBout['kind'], 'second'> | 'pitch';

// A pitcher really owns a barrel. No invisible egg or proxy enemy for physical attacks.
const OPENER: Record<BossActor, Opening> = {
  baler: 'pitch',
  jaws: 'pitch',
  piano: 'pitch',
  officeGoose: 'tower',
  mothership: 'hatch',
  reaper: 'box',
  lobster: 'box',
  turkey: 'wheel',
  boar: 'wheel',
  diva: 'tower',
  appendix: 'hatch',
  sun: 'pitch',
  organCart: 'cart',
  cuckoo: 'box',
  floss: 'box',
  popcorn: 'hatch',
  frostbite: 'wheel',
  blender: 'box',
  toasterBoss: 'box',
  shitbeard: 'hatch',
  maitre: 'wheel',
  widow: 'suit',
  dove: 'tower',
  rites: 'box',
  blueSun: 'pitch',
  rent: 'tower',
  sugar: 'pitch',
  claw: 'pitch',
  postmaster: 'pitch',
  ray: 'wheel',
  exorcyst: 'suit',
  codfish: 'tower',
  chef: 'pan',
  granny: 'wheel',
  forceps: 'tower',
  sphincter: 'wheel',
  brenda: 'box',
};

function joint(s: FuryState, host: ActorId) {
  if (host === 'organCart') return 'cart';
  if (host === 'chef' && s.stop >= 36) return 'pan';
  return 'second';
}

/** The second performer shares the mechanism instead of starting a second solo. */
export function beginBout(
  s: FuryState,
  actor: ActorId,
  role: BossRole,
): BossBout | undefined {
  if (!hasAct(actor)) return;
  // The Sugar Baron pays the arcade in sweets. The Claw delivers its prize
  // in a second parcel for the postman, right down to the real return stamp.
  if (actor === 'sugar' || actor === 'claw') return;
  const host =
    role === 'guest' ? s.enemies.find((e) => e.kind === 'boss') : undefined;
  const kind = host ? joint(s, host.actor) : OPENER[actor];
  const changed = s.time;
  const hit = -1;
  switch (kind) {
    case 'box':
      return { kind, changed, hit, counters: 0, move: 'jab' };
    case 'hatch':
      return { kind, changed, hit, sent: 0, move: 'open' };
    case 'wheel':
      return { kind, changed, hit, taps: 0, move: 'roll' };
    case 'tower':
      return { kind, changed, hit, tier: 2, lean: 0, move: 'carry' };
    case 'suit':
      return { kind, changed, hit, left: true, right: true, move: 'left' };
    case 'cart':
      return {
        kind,
        changed,
        hit,
        taps: 0,
        move: s.stop < 36 ? 'roll' : 'steal',
      };
    case 'pan':
      return { kind, changed, hit, flips: 0, move: 'swing' };
    case 'second':
      return { kind, changed, hit, move: 'hold' };
    case 'pitch':
      return undefined;
  }
}
