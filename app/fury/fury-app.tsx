import { useCallback, useEffect, useState } from 'react';
import { hashSeed } from '../../lib/game/content';
import { FurySound } from '../../lib/fury/audio/sound';
import {
  bankFuryProgress,
  furyStorage,
  readFurySave,
  writeFurySave,
  type FurySave,
} from '../../lib/fury/save';
import type { Checkpoint, FuryState } from '../../lib/fury/types';
import { FuryArena } from './fury-arena';
import { FuryCrash } from './fury-crash';
import { FuryResults } from './fury-results';
import { FuryTitle, type FuryMode } from './fury-title';

type Screen = 'title' | 'run' | 'results';

interface Run {
  key: number;
  seed: number;
  daily: string | null;
  /** The level to start from, or null for the first. */
  resume: Checkpoint | null;
  tutorial: boolean;
}

type Plan = Omit<Run, 'key' | 'tutorial'>;

interface Outcome {
  state: FuryState;
  fresh: boolean;
}

/** A daily run shares its seed with everyone playing that calendar day. */
function planRun(mode: FuryMode, save: FurySave): Plan {
  const day = new Date().toISOString().slice(0, 10);
  if (mode === 'daily')
    return { seed: hashSeed('fury-daily:' + day), daily: day, resume: null };
  if (mode === 'continue' && save.run)
    return { seed: save.run.seed, daily: null, resume: save.run };
  const seed = hashSeed(day + ':' + save.runs + ':' + performance.now());
  return { seed, daily: null, resume: null };
}

/** Where a run that has just cleared a level picks up again. */
function nextLevel(state: FuryState): Checkpoint {
  return {
    seed: state.seed,
    stop: state.stop + 1,
    tries: 0,
    perks: [...state.perks],
    tally: { ...state.tally, combo: 0 },
  };
}

/** What a death, or a cleared level, writes to the save. */
function settle(
  save: FurySave,
  state: FuryState,
  daily: string | null,
  died: boolean,
): FurySave {
  const banked = bankFuryProgress(
    save,
    state.tally,
    state.checkpoint.tally,
    state.stop + (died ? 0 : 1),
    daily,
  );
  const runs = save.runs + (died ? 1 : 0);
  const feats = [...new Set([...save.feats, ...state.feats])];
  if (daily) return { ...banked, runs, feats };
  const run = died ? state.checkpoint : nextLevel(state);
  return { ...banked, runs, feats, run };
}

/** The save, and the one way to change it. */
function useFurySave() {
  const [save, setSave] = useState<FurySave>(() => readFurySave(furyStorage()));
  const [problem, setProblem] = useState('');
  const store = useCallback((next: FurySave) => {
    setProblem(writeFurySave(furyStorage(), next));
    setSave(next);
  }, []);
  return { save, store, problem };
}

/** The audio device, made on the first tap because browsers insist. */
function useDevice(save: FurySave) {
  const [sound, setSound] = useState<FurySound | null>(null);
  useEffect(() => () => sound?.dispose(), [sound]);
  const wake = useCallback(() => {
    const device = sound ?? new FurySound(save);
    if (!sound) setSound(device);
    void device.unlock();
  }, [save, sound]);
  return { sound, wake };
}

/** Which screen is up, the run being played and how the last one ended. */
function useRuns(
  save: FurySave,
  store: (next: FurySave) => void,
  wake: () => void,
) {
  const [screen, setScreen] = useState<Screen>('title');
  const [run, setRun] = useState<Run>({
    key: 0,
    seed: 1,
    daily: null,
    resume: null,
    tutorial: false,
  });
  const [last, setLast] = useState<Outcome | null>(null);
  const tutorial = !save.tutorialDone;

  const launch = useCallback(
    (plan: Plan) => {
      wake();
      setRun((old) => ({ ...plan, tutorial, key: old.key + 1 }));
      setScreen('run');
    },
    [tutorial, wake],
  );

  const begin = useCallback(
    (mode: FuryMode) => {
      if (mode === 'fresh' && save.run) store({ ...save, run: null });
      launch(planRun(mode, save));
    },
    [save, store, launch],
  );

  const cleared = useCallback(
    (state: FuryState) => store(settle(save, state, run.daily, false)),
    [save, store, run.daily],
  );

  const finish = useCallback(
    (state: FuryState) => {
      setLast({ state, fresh: state.tally.score > save.best });
      store(settle(save, state, run.daily, true));
      setScreen('results');
    },
    [save, store, run.daily],
  );

  const again = useCallback(() => {
    if (!last) return;
    const resume = last.state.checkpoint;
    launch({ seed: run.seed, daily: run.daily, resume });
  }, [last, run.seed, run.daily, launch]);

  const restart = useCallback(
    (state: FuryState) => {
      launch({ seed: run.seed, daily: run.daily, resume: state.checkpoint });
    },
    [run.seed, run.daily, launch],
  );

  const toTitle = useCallback(() => setScreen('title'), []);
  const ends = { cleared, finish, again, restart, toTitle };
  return { screen, run, last, begin, ...ends };
}

/** The brawl: title, a run, and the autopsy, sharing one audio device. */
function FuryGame() {
  const { save, store, problem } = useFurySave();
  const { sound, wake } = useDevice(save);
  const runs = useRuns(save, store, wake);
  const toggle = useCallback(
    (part: 'music' | 'effects') => {
      const next = { ...save, [part]: !save[part] };
      sound?.setMix(next);
      store(next);
    },
    [save, store, sound],
  );

  if (runs.screen === 'title' || !sound)
    return (
      <main className="fury">
        <FuryTitle
          save={save}
          problem={problem}
          onPlay={runs.begin}
          onToggle={toggle}
        />
      </main>
    );
  const { run, last } = runs;
  return (
    <main className="fury">
      <FuryArena
        key={run.key}
        sound={sound}
        seed={run.seed}
        resume={run.resume}
        tutorial={run.tutorial}
        feats={save.feats}
        onDead={runs.finish}
        onCleared={runs.cleared}
        onRestart={runs.restart}
        onQuit={runs.toTitle}
      />
      {runs.screen === 'results' && last && (
        <FuryResults
          state={last.state}
          save={save}
          fresh={last.fresh}
          daily={run.daily !== null}
          onAgain={runs.again}
          onTitle={runs.toTitle}
        />
      )}
    </main>
  );
}

/** Names the tab after the brawl and darkens the browser's bars to match. */
function useShopFront() {
  useEffect(() => {
    document.title = 'Hoof & Yeet: Hind Legs of Fury';
    document
      .querySelector('meta[name="theme-color"]')
      ?.setAttribute('content', '#120a12');
  }, []);
}

/** The brawl, with something underneath to catch it if it falls over. */
export function FuryApp() {
  useShopFront();
  return (
    <FuryCrash>
      <FuryGame />
    </FuryCrash>
  );
}
