import { useCallback, useLayoutEffect, useRef } from 'react';
import type { PreparedHost } from '../../../../packages/host/src/index';
import type { FuryAudio } from '../audio/audio';
import type { FuryPreview } from '../preview';
import { activateFury, playingHost } from '../launch';
import { openingModules } from '../modules';
import type { FurySave } from '../save/save';
import type { FuryOptions } from '../sim/fresh';
import { optionsFor, planRun, type FuryPlan, type FuryMode } from './selection';
import { readBoot } from './fury-arena';

/** How this page plays its runs: a DEV or e2e boot request, or as a player would. */
export const FURY_BOOT = readBoot();

let game: typeof import('./start/fight') | undefined;

/** The first selection can atomically claim a prepared title preview, including in-flight pictures. */
export function preparedFight(host: PreparedHost) {
  const live = playingHost(host.current.get());
  return live && game ? { live, game } : null;
}

/** Start the render and fight code together. A missed import leaves the selected level retryable. */
export async function loadFight(host: PreparedHost) {
  const [live, battle] = await openingModules(
    activateFury(host),
    import('./start/fight'),
  );
  game = battle;
  return { live, game: battle };
}

interface Selected {
  mode: FuryMode;
  plan: FuryPlan;
  save: FurySave;
  options: FuryOptions;
}

async function warmTitle(
  host: PreparedHost,
  audio: FuryAudio,
): Promise<FuryPreview | 'missed'> {
  // A narrow title defers its postcard until rotation. Its lazy images may never decode.
  const art = document.querySelectorAll<HTMLImageElement>(
    '.fury-title img:not([loading="lazy"])',
  );
  const [fight] = await Promise.allSettled([
    loadFight(host),
    audio.titleReady,
    document.fonts.ready,
    ...Array.from(art, (image) => image.decode()),
  ]);
  if (fight.status === 'rejected') return 'missed';
  return new fight.value.game.FuryPreview(audio, host.platform.deviceClass);
}

function canWarm(host: PreparedHost, prefersReducedData: () => boolean) {
  return (
    host.platform.lifecycle.visibility === 'visible' && !prefersReducedData()
  );
}

/** Wait for the visible title and its music before borrowing download slots. */
function watchTitle(
  host: PreparedHost,
  audio: FuryAudio,
  prefersReducedData: () => boolean,
  update: (next: FuryPreview | null) => void,
) {
  const { frames, lifecycle } = host.platform;
  let stage:
    | 'painting'
    | 'idle'
    | 'loading'
    | FuryPreview
    | 'missed'
    | 'closed' = 'painting';
  function warmed(next: FuryPreview | 'missed') {
    if (stage === 'closed') return;
    // Only an explicit launch retries a failed import. Hiding and showing the tab cannot retry it.
    stage = next;
    sync();
  }
  function sync() {
    const allowed = canWarm(host, prefersReducedData);
    if (typeof stage === 'object') update(allowed ? stage : null);
    if (stage !== 'idle' || !allowed) return;
    stage = 'loading';
    void warmTitle(host, audio).then(warmed);
  }
  const stop = lifecycle.on(sync);
  let frame = frames.onFrame(() => {
    frame();
    // The first callback still runs before paint. Give the title one presentation before WebGL.
    frame = frames.onFrame(() => {
      frame();
      stage = 'idle';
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

/** A fast tap, a different ticket or a save from another tab may supersede the preview. */
function launchPlan(held: Selected | null, mode: FuryMode, save: FurySave) {
  if (held?.mode !== mode || held.save !== save)
    return planRun(mode, save, FURY_BOOT.seed);
  return held.plan;
}

/** A hidden page holds no borrowed pictures. A new save takes effect even while the title paints. */
export function useTitlePlan(
  host: PreparedHost,
  title: { audio: FuryAudio; save: FurySave } | null,
  prefersReducedData: () => boolean,
) {
  const selected = useRef<Selected | null>(null);
  const preview = useRef<FuryPreview | null>(null);
  const audio = title?.audio;
  const select = useCallback(
    (mode: FuryMode) => {
      if (!title) return;
      const { save } = title;
      const plan = planRun(mode, save, FURY_BOOT.seed);
      const options = optionsFor(plan, save, FURY_BOOT.seed);
      selected.current = { mode, plan, save, options };
      preview.current?.select(options, save);
    },
    [title],
  );
  useLayoutEffect(() => {
    if (!audio) return undefined;
    return watchTitle(host, audio, prefersReducedData, (next) => {
      if (preview.current === next) return;
      preview.current?.clear();
      preview.current = next;
      const held = selected.current;
      if (held) next?.select(held.options, held.save);
    });
  }, [audio, host, prefersReducedData]);
  const launch = (mode: FuryMode, save: FurySave) =>
    launchPlan(selected.current, mode, save);
  const release = () => {
    selected.current = null;
    preview.current?.clear();
  };
  return { select, launch, release };
}
