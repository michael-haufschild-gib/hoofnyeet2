import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { hashSeed, signal } from '../../../../packages/core/src/index';
import type { Host, Run } from '../../../../packages/host/src/index';
import {
  openStore,
  type SaveStore,
  webPlatform,
} from '../../../../packages/platform/src/index';
import { useHost, useSignal } from '../../../../packages/react/src/index';
import type { FuryAudio } from '../audio/audio';
import { HeldFrames, holdPlatform } from '../debug';
import {
  createFuryHost,
  furyAudio,
  furyGame,
  type FuryKit,
  type FuryTypes,
  prepareFury,
} from '../game';
import { FURY_SAVE, type FurySave } from '../save/save';
import type { FuryOptions } from '../sim/fresh';
import type { Checkpoint, FuryState } from '../sim/types/types';
import { FuryArena, type FuryMatch, readBoot, shareRun } from './fury-arena';
import { FuryCrash, FuryLoadError } from './fury-crash';
import { ButtonAudio } from './paper/button';
import { FuryTitle, furyToday, type FuryMode } from './fury-title';

/** How this page plays its runs: a DEV or e2e boot request, or as a player would. */
const BOOT = readBoot();

/** useHost's create: Fury's host in the page's container, its frames held when the boot asks. */
async function createPageHost(container: HTMLElement) {
  const page = webPlatform(container);
  const host = await createFuryHost(
    container,
    BOOT.hold === true ? holdPlatform(page) : page,
  );
  if (host === 'unsupported') page.dispose();
  return host;
}

/** Where a run starts: its seed, its daily day (null for the endless run) and its level. */
interface Plan {
  seed: number;
  daily: string | null;
  /** The level to start from, or null for the first. */
  resume: Checkpoint | null;
  /** The checkpoint New may replace, even after a loading retry. */
  replacing?: Checkpoint | null;
}

/** A daily run shares its seed with everyone playing that calendar day. */
function planRun(mode: FuryMode, save: FurySave): Plan {
  const day = furyToday();
  if (mode === 'daily')
    return { seed: hashSeed('fury-daily:' + day), daily: day, resume: null };
  if (mode === 'continue' && save.run)
    return { seed: save.run.seed, daily: null, resume: save.run };
  const seed = hashSeed(day + ':' + save.runs + ':' + performance.now());
  return { seed, daily: null, resume: null, replacing: save.run };
}

/** What a level of the run starts from, for a player with `save`. */
function optionsFor(
  seed: number,
  resume: Checkpoint | null,
  save: FurySave,
): FuryOptions {
  return {
    seed: BOOT.seed ?? seed,
    tutorial: !save.tutorialDone,
    resume,
    feats: save.feats,
  };
}

/** Why the latest write kept no progress, or an empty string. */
function problemOf(result: 'ok' | 'quota' | 'blocked' | 'unavailable') {
  if (result === 'ok') return '';
  return result === 'quota'
    ? 'Storage is full. Progress wasn’t saved.'
    : 'Storage is blocked. Progress wasn’t saved.';
}

function saveWarning(store: SaveStore<FurySave>) {
  const { opened } = store;
  if (opened.from !== 'fresh') return '';
  if (opened.why === 'newer')
    return 'A newer version made your save. This game can’t overwrite it.';
  if (opened.why === 'corrupt')
    return 'Your save is damaged. A new game will start at level 1.';
  return '';
}

interface SavedTitle {
  save: FurySave;
  audio: FuryAudio;
  problem: string;
}

/** The title and the run take turns owning the store, including changes from other tabs. */
function useTitleSave(host: Host, open: boolean) {
  const store = useRef<SaveStore<FurySave> | null>(null);
  const [shown] = useState(() => signal<SavedTitle | null>(null));
  const current = useSignal(shown);
  useLayoutEffect(() => {
    if (!open) return undefined;
    const { kv, lifecycle } = host.platform;
    const opened = openStore(FURY_SAVE, kv, lifecycle);
    store.current = opened;
    const audio = shown.get()?.audio ?? furyAudio(host);
    const display = (save: FurySave, problem = '') => {
      audio.setMix(save);
      shown.set({ audio, save, problem });
    };
    display(opened.read(), saveWarning(opened));
    const leave = audio.menu.open(lifecycle);
    const stop = opened.external((save) => display(save));
    return () => {
      leave();
      stop();
      opened.close();
      store.current = null;
    };
  }, [host, open, shown]);
  const toggle = (part: 'music' | 'effects', unlock: boolean) => {
    const opened = store.current;
    if (unlock || !opened || !current) return;
    const enabled = !opened.read()[part];
    const result = opened.commit((latest) => ({ ...latest, [part]: enabled }));
    const save = opened.read();
    const problem =
      result === 'blocked'
        ? saveWarning(opened) || problemOf(result)
        : problemOf(result);
    const { audio } = current;
    audio.setMix(save);
    shown.set({ audio, save, problem });
  };
  return { current, toggle };
}

/** A failed launch keeps its original plan, including the seed for a retry. */
type Screen =
  | { readonly kind: 'title' }
  | { readonly kind: 'failed'; readonly plan: Plan }
  | {
      readonly kind: 'run';
      readonly plan: Plan;
      readonly match: FuryMatch | null;
    };

const TITLE: Screen = { kind: 'title' };

/**
 * Leave an existing checkpoint in place until the new run actually banks
 * progress. An abandoned start or a missing picture costs no levels.
 */
async function begin(
  host: Host,
  plan: Plan,
  save: FurySave,
  audio: FuryAudio,
  show: (screen: Screen) => void,
) {
  const options = optionsFor(plan.seed, plan.resume, save);
  const clock =
    host.platform.frames instanceof HeldFrames ? 'performance' : 'audio';
  show({ kind: 'run', plan, match: null });
  let kit: FuryKit | null = null;
  let run: Run<FuryTypes>;
  try {
    kit = await prepareFury(audio, options);
    run = host.start(furyGame(kit, plan.daily, clock, plan.replacing), options);
  } catch {
    kit?.art.dispose();
    audio.pin([]);
    show({ kind: 'failed', plan });
    return;
  }
  shareRun(host, run, kit);
  const { art } = kit;
  const match: FuryMatch = {
    run,
    replacing: plan.replacing,
    onward: ({ route, stop, perks }) => art.prepareStop(route, stop + 1, perks),
  };
  show({ kind: 'run', plan, match });
}

interface RunProps {
  host: Host;
  screen: Extract<Screen, { kind: 'run' }>;
  onQuit: () => void;
}

/** A run on the page's canvas; Again and Start this level over replay its level from its checkpoint. */
function RunPage({ host, screen, onQuit }: RunProps) {
  const { match, plan } = screen;
  const run = match?.run;
  const again = (state: FuryState) =>
    run?.restart(optionsFor(state.seed, state.checkpoint, run.save.get()));
  const quit = () => {
    run?.dispose();
    onQuit();
  };
  return (
    <FuryArena
      host={host}
      match={match}
      daily={plan.daily !== null}
      onAgain={again}
      onRestart={again}
      onQuit={quit}
    />
  );
}

/** The brawl on the page's host: the title, and runs, sharing one canvas and one audio device. */
function FuryPage({ host }: { host: Host }) {
  const [screen, setScreen] = useState<Screen>(TITLE);
  const { current, toggle } = useTitleSave(host, screen.kind !== 'run');
  const playback = useSignal(current?.audio.menu.status ?? null);
  if (!current || !playback) return <main className="fury" />;
  const { audio, save, problem } = current;
  const quit = () => setScreen(TITLE);
  const start = (plan: Plan) => {
    void begin(host, plan, save, audio, setScreen);
  };
  return (
    <ButtonAudio value={audio.menu}>
      <main className="fury">
        {screen.kind === 'run' ? (
          <RunPage host={host} screen={screen} onQuit={quit} />
        ) : screen.kind === 'failed' ? (
          <FuryLoadError onRetry={() => start(screen.plan)} onQuit={quit} />
        ) : (
          <FuryTitle
            save={save}
            platform={host.platform}
            problem={problem}
            playback={playback}
            onPlay={(mode) => start(planRun(mode, save))}
            onToggle={toggle}
          />
        )}
      </main>
    </ButtonAudio>
  );
}

/** The page's host, or what to show while it boots or when the browser cannot draw it. */
function FuryGame() {
  const host = useHost(createPageHost);
  if (host === null) return <main className="fury" />;
  if (host === 'unsupported')
    return (
      <main className="fury">
        <section className="fury-crash" role="alert">
          <h1>This browser cannot draw the brawl</h1>
          <p>Hind Legs of Fury needs WebGL 2. Try a newer browser.</p>
        </section>
      </main>
    );
  return <FuryPage host={host} />;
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
