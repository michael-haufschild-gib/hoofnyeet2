import { bossAct } from '../../src/sim/content/bosses';
import { STEP } from '../../src/sim/tuning';
import { WAVES } from '../../src/sim/content/realms';
import { createFury } from '../../src/sim/sim';
import type { PerkId } from '../../src/sim/types/perk-ids';
import type { Enemy, FuryState } from '../../src/sim/types/types';
import type { FuryAction } from '../../src/sim/def';
import { playButtons } from './entrants';
import { perfectBot, stepOnce } from '../support/fury-bot';

/** The late tour in running order. The last four numbers measure the art rather than the flight. */
export const ENCORES = [
  ['organCart', 'beatingHeart', 'The Organ Cart', 'organ-cart', 66, 130, 90, 0],
  ['floss', 'saintMolar', 'Father Floss', 'floss', 75, 67, 86, -1],
  ['popcorn', 'cornEye', 'The Concession', 'concession', 79, 97, 93, -1],
  ['frostbite', 'toeTeeth', 'Doctor Frostbite', 'frostbite', 81, 59, 94, -1],
  ['blender', 'yolkEye', 'The Lunar Blender', 'blender', 82, 133, 104, -1],
  ['toasterBoss', 'burntSoul', 'The Soul Toaster', 'toaster', 43, 185, 92, -1],
  [
    'shitbeard',
    'chainPlug',
    'Commodore Shitbeard',
    'shitbeard',
    84,
    25,
    96,
    -1,
  ],
  ['maitre', 'spareArm', 'The Maître Dead', 'maitre', 79, 174, 104, -1],
  ['widow', 'hotFossil', 'The Merry Widow', 'widow', 78, 91, 104, -1],
  ['dove', 'glassTear', 'Dame Mourning Dove', 'dove', 78, 169, 90, -1],
  ['rites', 'waxSeal', 'The Last Rites Worm', 'rites', 82, 121, 86, -1],
  ['blueSun', 'veiledEgg', 'The Blue Bastard', 'blue', 84, 92, 88, 0],
  ['rent', 'padlockEgg', 'The Rent Cock', 'rent', 82, 172, 88, -1],
  ['sugar', 'boiledOrb', 'The Sugar Baron', 'sugar', 78, 98, 85, -1],
  ['claw', 'clawPod', 'The Clawful Truth', 'claw', 81, 33, 82, -1],
  ['postmaster', 'stampEgg', 'The Postmaster', 'postmaster', 85, 143, 94, -1],
  ['ray', 'lavaYolk', 'Ray de Plume', 'ray', 65, 74, 92, -1],
  ['exorcyst', 'cursedEgg', 'The Exorcyst', 'exorcyst', 84, 132, 97, -1],
  ['codfish', 'codSoap', 'The Hand of Cod', 'cod', 72, 54, 84, -1],
  ['chef', 'friedSibling', 'Chef Cannibalegg', 'chef', 76, 104, 88, 1],
  ['granny', 'grannyTeeth', 'Granny Raptor', 'granny', 74, 76, 92, -1],
  ['forceps', 'brassBell', 'Madame Forceps', 'forceps', 77, 106, 90, -1],
  ['sphincter', 'marbleEgg', 'The Sphincter', 'sphincter', 84, 25, 100, -1],
  ['brenda', 'dawnEgg', 'Brenda & Son', 'brenda', 83, 97, 102, -1],
] as const;

/** Let the last empty wave change the music and ring the bell on its own beat. */
export function bossBout(
  stop: number,
  seed = 11,
  clock = 0,
  perks: PerkId[] = [],
  tries = 0,
) {
  const resume = {
    seed,
    stop,
    tries,
    perks,
    tally: createFury({ seed }).tally,
  };
  const s = createFury({ seed, resume });
  s.step = clock;
  s.levelStep = clock;
  s.time = clock * STEP;
  s.since = s.time;
  s.grid.zero += s.time;
  // A translated checkpoint still owes each crew member its opening delay.
  for (const hand of s.gadgets) hand.next += s.time;
  s.phase = 'wave';
  s.wave = WAVES - 1;
  for (let i = 0; i < 60; i += 1) {
    stepOnce(s);
    if (s.enemies.length > 0) break;
  }
  const host = s.enemies[0];
  if (host?.kind !== 'boss') throw new Error('No headliner');
  return { s, host };
}

/** Fit an actual barrel to the actor for a release, volley or recoil test. */
export function loadBarrel(boss: Enemy) {
  if (!boss.bout) return;
  delete boss.bout;
  boss.ammo = bossAct(boss.actor).second ? 2 : 1;
}

/** Isolate just the lead weapon. Never change the partner's job. */
export function armedLead(...args: Parameters<typeof bossBout>) {
  const bill = bossBout(...args);
  loadBarrel(bill.host);
  return bill;
}

/** Isolate the retained barrel choreography from the billed opening.
 * Both perches, escorts, windup, return and any interruption still run live. */
export function barrelBout(...args: Parameters<typeof bossBout>) {
  const bill = bossBout(...args);
  for (const boss of bill.s.enemies) if (boss.kind === 'boss') loadBarrel(boss);
  return bill;
}

/** Wait for the actor's real first move before testing a wound or dismissal. */
export function firstExchange(s: FuryState, boss: Enemy) {
  for (let ticks = 0; ticks < 240; ticks++) {
    const events = stepOnce(s);
    for (const act of events) {
      if (act.type === 'windup' && act.uid === boss.uid) return;
      if (act.type === 'shot' && act.owner === boss.uid) return;
    }
  }
  throw new Error('No opening attack from ' + boss.actor);
}

/** Win the physical exchange through ordinary controls. Return while the real
 * loose prop is still on its owner's hand, before the launch. */
export function dislodge(s: FuryState, boss: Enemy) {
  if (!boss.bout || boss.ammo) throw new Error('Expected a physical opener');
  for (let step = 0; step < 520; step++) {
    const keys: FuryAction[] = [];
    perfectBot(s, (key) => keys.push(key));
    playButtons(s, ...keys);
    if (boss.bout.dislodged && boss.ammo === 1) return;
  }
  throw new Error('No counter-pitch from ' + boss.actor);
}

/** Wait for the selected headliner's first real projectile. */
export function bossLaunch(s: FuryState, boss: Enemy) {
  for (let i = 0; i < 240; i += 1) {
    stepOnce(s);
    const live = s.enemies.find(
      (e) => e.kind === 'shot' && e.owner === boss.uid,
    );
    if (live) return live;
  }
  throw new Error('No opening shot from ' + boss.actor);
}

/** Expected travel excludes the planted warning and depends on the move. */
export function expectedRunUp(enemy: Enemy) {
  switch (enemy.bout?.move) {
    case 'left':
    case 'low':
      return 0.55;
    case 'upper':
    case 'brace':
      return 0.61;
    case 'swing':
    case 'cross':
      return 0.52;
    default:
      return 0.45;
  }
}

/** Miss or counter on a specific live boss tick, never after the fight. */
export function bossPunch(s: FuryState, tick: number, key: 'L' | 'R') {
  while (s.step < tick - 1 && s.phase === 'boss') playButtons(s);
  if (s.step !== tick - 1 || s.phase !== 'boss')
    throw new Error('No live boss on tick ' + tick);
  return playButtons(s, key);
}
