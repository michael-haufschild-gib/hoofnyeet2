import { hashSeed } from '../../../../packages/core/src/index';
import type { FurySave } from '../save/save';
import type { FuryOptions } from '../sim/fresh';
import type { Checkpoint } from '../sim/types/types';
import type { FuryMode } from './fury-title';

/** Where a run starts: its seed, its daily day (null for the endless run) and its level. */
export interface FuryPlan {
  seed: number;
  daily: string | null;
  /** The level to start from, or null for the first. */
  resume: Checkpoint | null;
  /** The checkpoint New may replace, even after a loading retry. */
  replacing?: Checkpoint | null;
}

/** Every player faces the same opening on this calendar day. */
export function planRun(mode: FuryMode, save: FurySave, day: string): FuryPlan {
  if (mode === 'daily')
    return { seed: hashSeed('fury-daily:' + day), daily: day, resume: null };
  if (mode === 'continue' && save.run)
    return { seed: save.run.seed, daily: null, resume: save.run };
  const seed = hashSeed(day + ':' + save.runs + ':' + performance.now());
  return { seed, daily: null, resume: null, replacing: save.run };
}

/** The same setup drives the preview, launch and any rematch. */
export function optionsFor(
  plan: FuryPlan,
  save: FurySave,
  seed = plan.seed,
): FuryOptions {
  return {
    seed,
    tutorial: !save.tutorialDone && (plan.daily ? 'hints' : true),
    resume: plan.resume,
    feats: save.feats,
  };
}
