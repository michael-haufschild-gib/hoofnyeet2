import { hashSeed } from '../../../../packages/core/src/index';
import type { FuryReplacement } from '../progress';
import type { FurySave } from '../save/save';
import { draws } from '../sim/draws';
import { blankFury, checkpointOf, type FuryOptions } from '../sim/fresh';
import { perkTray } from '../sim/gear/loot';
import type { Checkpoint } from '../sim/types/types';

/** Continue a save, pick a starting level or enter today's shared run. */
export type FuryMode = 'continue' | 'fresh' | 'challenge' | 'stroke' | 'daily';

/** Where a run starts: its seed, its daily day (null for the endless run) and its level. */
export interface FuryPlan {
  seed: number;
  daily: string | null;
  /** The level to start from, or null for the first. */
  resume: Checkpoint | null;
  /** The checkpoint New may replace, even after a loading retry. */
  replacing?: FuryReplacement;
}

/** New run levels are shown from one, but the tour counts stops from zero. */
export function startStop(mode: FuryMode): 0 | 15 | 24 {
  if (mode === 'challenge') return 15;
  return mode === 'stroke' ? 24 : 0;
}

// Reopen each shop with its actual loadout. Crossing without travel adds
// the regular crew but never a demolition, a combat result or a complete time.
function openingKit(seed: number, stop: number) {
  let resume = blankFury({ seed }).checkpoint;
  while (resume.stop < stop) {
    const s = blankFury({ seed, resume });
    const tray = perkTray(s, 0);
    const pick = draws(seed, 'fury:offer', s.stop, 1);
    const perk = tray[Math.floor(pick() * tray.length)];
    if (perk) s.perks.push(perk);
    resume = checkpointOf(s, 'next');
  }
  return resume;
}

/** Every player faces the same opening on this calendar day. */
export function planRun(
  mode: FuryMode,
  save: FurySave,
  day: string,
  fixedSeed?: number,
): FuryPlan {
  if (mode === 'daily')
    return { seed: hashSeed('fury-daily:' + day), daily: day, resume: null };
  if (mode === 'continue' && save.run)
    return { seed: save.run.seed, daily: null, resume: save.run };
  const seed =
    fixedSeed ?? hashSeed(day + ':' + save.runs + ':' + performance.now());
  const stop = startStop(mode);
  const resume = stop ? openingKit(seed, stop) : null;
  return { seed, daily: null, resume, replacing: { stop, previous: save.run } };
}

/** The same setup drives the preview, launch and any rematch. */
export function optionsFor(
  plan: FuryPlan,
  save: FurySave,
  seed = plan.seed,
): FuryOptions {
  return {
    seed: plan.resume?.seed ?? seed,
    tutorial:
      !plan.resume?.stop && !save.tutorialDone && (plan.daily ? 'hints' : true),
    resume: plan.resume,
    feats: save.feats,
  };
}
