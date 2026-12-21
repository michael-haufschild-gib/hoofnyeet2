import { hashSeed } from '../../../../packages/core/src/index';
import type { FuryReplacement } from '../progress';
import type { FurySave } from '../save/save';
import { draws } from '../sim/draws';
import { blankFury, checkpointOf, type FuryOptions } from '../sim/fresh';
import { perkTray } from '../sim/gear/loot';
import type { Checkpoint } from '../sim/types/types';

/** The highest selectable start. The tour itself can carry on past this level. */
export const FREE_PLAY_LIMIT = 200;

/** Continue an existing career, open a new one, or start a session without banking. */
export type FuryMode =
  | 'continue'
  | 'fresh'
  | 'challenge'
  | 'stroke'
  | { readonly freeLevel: number; readonly watch?: true };

/** Shared by the title preview, the run and any rematches. */
export interface FuryPlan {
  seed: number;
  free: boolean;
  /** The computer plays a private Free Play session. */
  watch?: true;
  /** The level to start from, or null for the first. */
  resume: Checkpoint | null;
  /** The checkpoint New may replace, even after a loading retry. */
  replacing?: FuryReplacement;
}

/** New run levels are shown from one, but the tour counts stops from zero. */
export function startStop(mode: FuryMode) {
  if (typeof mode === 'object') {
    const level = mode.freeLevel;
    if (!Number.isInteger(level) || level < 1 || level > FREE_PLAY_LIMIT)
      throw new RangeError('Invalid Free Play level');
    return level - 1;
  }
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

/** Draw a legal opening once, before the loader claims its actors and costumes. */
export function planRun(
  mode: FuryMode,
  save: FurySave,
  fixedSeed?: number,
): FuryPlan {
  if (mode === 'continue' && save.run)
    return { seed: save.run.seed, free: false, resume: save.run };
  const stop = startStop(mode);
  const seed =
    fixedSeed ??
    hashSeed(Date.now() + ':' + save.runs + ':' + performance.now());
  const resume = stop ? openingKit(seed, stop) : null;
  if (typeof mode === 'object') {
    if (resume) resume.clock = { runTicks: 0, levelTicks: 0, partial: false };
    return {
      seed,
      free: true,
      resume,
      ...(mode.watch && { watch: mode.watch }),
    };
  }
  return { seed, free: false, resume, replacing: { stop, previous: save.run } };
}

/** The same setup drives the preview, launch and any rematch. */
export function optionsFor(
  plan: FuryPlan,
  save: FurySave,
  seed = plan.seed,
): FuryOptions {
  return {
    seed: plan.resume?.seed ?? seed,
    tutorial: !plan.free && !plan.resume?.stop && !save.tutorialDone,
    resume: plan.resume,
    feats: plan.free ? [] : save.feats,
  };
}
