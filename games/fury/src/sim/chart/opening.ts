import { REALMS } from '../content/realms';
import type { ActorId } from '../content/roster';
import type { PerkId } from '../types/perk-ids';
import type { FuryState, Note, Side } from '../types/types';

type Role = 'grunt' | 'runner' | 'tank' | 'thrower';
type Beat = readonly [
  beat: number,
  side: Side,
  actor: ActorId,
  kind?: Role,
  speed?: number,
];

const PACE: Record<Role, number> = {
  grunt: 175,
  runner: 317,
  tank: 162,
  thrower: 198,
};

// The first five stay beyond the preceding drive on their own side. Even
// the fourth hit's Scissor Kick falls short of the last pig.
const FARM: readonly Beat[] = [
  [0, -1, 'sheep'],
  [0, 1, 'sheep'],
  [6, -1, 'hindMan'],
  [10, 1, 'foreMan'],
  [14, -1, 'palePig'],
  // The right file sets out early so all three are in play even if
  // Buttercup fires on the first possible input after earning SPECIAL.
  [18, 1, 'panicWool', 'grunt', 150],
  [19, -1, 'wiener'],
  [20, 1, 'foreMan', 'grunt', 150],
  [21, -1, 'palePig'],
  [22, 1, 'wiener', 'grunt', 150],
  [23, -1, 'hindMan'],
];

const CHASE: readonly Beat[] = [
  [0, 1, 'fireGoose', 'runner'],
  [7, -1, 'sheep'],
  [8, 1, 'panicWool'],
];

const ALLEY: readonly Beat[] = [
  [0, 1, 'frosty'],
  [1, 1, 'pickle'],
  [2, 1, 'toast'],
  [3, 1, 'sourTrio'],
  [4, 1, 'pudding'],
  [5, 1, 'butter'],
];

const RICOCHET: readonly Beat[] = [
  [0, 1, 'frosty'],
  [1, 1, 'toast'],
  [2, -1, 'sourTrio'],
  [2.5, 1, 'pickle'],
  [3, -1, 'pudding'],
];

const DOWNPOUR: readonly Beat[] = [
  [0, 1, 'frosty'],
  [1, -1, 'pudding'],
  [3, 1, 'pickle'],
  [4, -1, 'toast'],
  [6, 1, 'sourTrio'],
  [7, -1, 'butter'],
];

const TANKS: readonly Beat[] = [
  [11, -1, 'donut', 'tank'],
  [16, 1, 'pickle'],
  // Leave the last doughnut a separate kick after the pickle knocks back the line.
  [19, 1, 'donut', 'tank'],
];

// First rabbit offers its own tomato as ammunition. The next stops just
// behind a clown, close enough to catch it before it can draw.
const CIRCUS: readonly Beat[] = [
  [0, -1, 'magicRabbit', 'thrower'],
  [9, 1, 'pieClown'],
  [10, 1, 'magicRabbit', 'thrower'],
  [10.5, 1, 'topHat'],
  [12, -1, 'ballerina'],
  [13, -1, 'aquaPenguin'],
  [15, 1, 'banshee', 'runner'],
];

function sweets(s: FuryState) {
  if (s.perks.includes('pinball')) return ALLEY;
  if (s.mods.rubber) return RICOCHET;
  return DOWNPOUR;
}

function opening(s: FuryState) {
  if (s.route.length !== REALMS.length) return null;
  if (s.stop === 0 && s.tutorial === true && s.route[0] === 'farm')
    return s.wave === 0 ? FARM : CHASE;
  if (s.wave !== 0) return null;
  if (s.stop === 1 && s.route[1] === 'candy') return [...sweets(s), ...TANKS];
  if (s.stop === 2 && s.route[2] === 'carnival') return CIRCUS;
  return null;
}

/** Three short openings share every approach, attack and score rule with a regular wave. */
export function openingChart(s: FuryState, start: number) {
  const score = opening(s);
  if (!score) return null;
  return score.map(
    ([beat, side, actor, kind = 'grunt', speed = PACE[kind]], index): Note => ({
      at: start + beat * s.grid.beat,
      side,
      kind,
      actor,
      v: speed,
      hp: kind === 'tank' ? 3 : 1,
      flips: 0,
      ammo: kind === 'thrower' ? 1 : 0,
      cloak: false,
      wait: score === FARM && index < 4,
      size: 1,
    }),
  );
}

/** The Farm teaches three perks first. An alternate route or a geared pony draws freely. */
export function firstFitting(s: FuryState): PerkId[] | null {
  if (
    s.stop !== 0 ||
    s.perks.length ||
    s.route.length !== REALMS.length ||
    s.route[0] !== 'farm'
  )
    return null;
  return ['pinball', 'rubber', 'frog'];
}
