import { useCallback, useLayoutEffect, useRef } from 'react';
import { hashSeed } from '../../../../packages/core/src/index';
import type { Host } from '../../../../packages/host/src/index';
import { prefersReducedData } from '../../../../packages/platform/src/index';
import type { FuryAudio } from '../audio/audio';
import { FuryPreview } from '../preview';
import type { FurySave } from '../save/save';
import type { FuryOptions } from '../sim/fresh';
import type { Checkpoint } from '../sim/types/types';
import { readBoot } from './fury-arena';
import { furyToday, type FuryMode } from './fury-title';

/** How this page plays its runs: a DEV or e2e boot request, or as a player would. */
export const FURY_BOOT = readBoot();

/** Where a run starts: its seed, its daily day (null for the endless run) and its level. */
export interface FuryPlan {
  seed: number;
  daily: string | null;
  /** The level to start from, or null for the first. */
  resume: Checkpoint | null;
  /** The checkpoint New may replace, even after a loading retry. */
  replacing?: Checkpoint | null;
}

/** A daily run shares its seed with everyone playing that calendar day. */
function planRun(mode: FuryMode, save: FurySave): FuryPlan {
  const day = furyToday();
  if (mode === 'daily')
    return { seed: hashSeed('fury-daily:' + day), daily: day, resume: null };
  if (mode === 'continue' && save.run)
    return { seed: save.run.seed, daily: null, resume: save.run };
  const seed = hashSeed(day + ':' + save.runs + ':' + performance.now());
  return { seed, daily: null, resume: null, replacing: save.run };
}

/** What a level of the run starts from, for a player with `save`. */
export function optionsFor(
  seed: number,
  resume: Checkpoint | null,
  save: FurySave,
): FuryOptions {
  return {
    seed: FURY_BOOT.seed ?? seed,
    tutorial: !save.tutorialDone,
    resume,
    feats: save.feats,
  };
}

interface Selected {
  mode: FuryMode;
  plan: FuryPlan;
  save: FurySave;
  options: FuryOptions;
}

/** Wait for the visible title and its music before borrowing download slots. */
function watchTitle(
  host: Host,
  audio: FuryAudio,
  update: (next: FuryPreview | null) => void,
) {
  if (prefersReducedData()) return undefined;
  const { frames, lifecycle, deviceClass } = host.platform;
  const opening = new FuryPreview(audio, deviceClass);
  let stage: 'painting' | 'ready' | 'closed' = 'painting';
  const sync = () => {
    if (stage !== 'ready') return;
    const allowed = lifecycle.visibility === 'visible' && !prefersReducedData();
    update(allowed ? opening : null);
  };
  const stop = lifecycle.on(sync);
  const frame = frames.onFrame(() => {
    frame();
    const art = document.querySelectorAll<HTMLImageElement>('.fury-title img');
    void Promise.allSettled([
      audio.titleReady,
      document.fonts.ready,
      ...Array.from(art, (image) => image.decode()),
    ]).then(() => {
      if (stage === 'closed') return;
      stage = 'ready';
      sync();
    });
  });
  return () => {
    stage = 'closed';
    frame();
    stop();
    update(null);
  };
}

/** A fast tap, a different button or a midnight rollover may supersede the preview. */
function launchPlan(held: Selected | null, mode: FuryMode, save: FurySave) {
  if (held?.mode !== mode || held.save !== save) return planRun(mode, save);
  if (mode === 'daily' && held.plan.daily !== furyToday())
    return planRun(mode, save);
  return held.plan;
}

/** A hidden page holds no borrowed pictures. A new save takes effect even while the title paints. */
export function useTitlePlan(
  host: Host,
  title: { audio: FuryAudio; save: FurySave } | null,
) {
  const selected = useRef<Selected | null>(null);
  const preview = useRef<FuryPreview | null>(null);
  const audio = title?.audio;
  const select = useCallback(
    (mode: FuryMode) => {
      if (!title) return;
      const { save } = title;
      const plan = planRun(mode, save);
      const options = optionsFor(plan.seed, plan.resume, save);
      selected.current = { mode, plan, save, options };
      preview.current?.select(options, save);
    },
    [title],
  );
  useLayoutEffect(() => {
    if (!audio) return undefined;
    return watchTitle(host, audio, (next) => {
      if (preview.current === next) return;
      preview.current?.clear();
      preview.current = next;
      const held = selected.current;
      if (held) next?.select(held.options, held.save);
    });
  }, [audio, host]);
  const launch = (mode: FuryMode, save: FurySave) =>
    launchPlan(selected.current, mode, save);
  const release = () => {
    selected.current = null;
    preview.current?.clear();
  };
  return { select, launch, release };
}
