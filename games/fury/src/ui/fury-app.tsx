import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';
import { hashSeed, signal } from '../../../../packages/core/src/index';
import type { Host, Run } from '../../../../packages/host/src/index';
import {
  openStore,
  type SaveStore,
  webPlatform,
} from '../../../../packages/platform/src/index';
import { useHost, useSignal } from '../../../../packages/react/src/index';
import type { FuryAudio, FuryMix } from '../audio/audio';
import { HeldFrames, holdPlatform } from '../debug';
import {
  createFuryHost,
  furyAudio,
  FURY_SAVE,
  furyGame,
  type FuryTypes,
  prepareFury,
} from '../game';
import type { FurySave } from '../save/save';
import type { FuryOptions } from '../sim/fresh';
import type { Checkpoint, FuryState } from '../sim/types/types';
import { FuryArena, readBoot, shareRun } from './fury-arena';
import { FuryCrash } from './fury-crash';
import { FuryTitle, type FuryMode } from './fury-title';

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
    ? 'Progress was not saved: storage is full.'
    : 'Progress was not saved: storage is blocked.';
}

/**
 * The save while the title is up, open over the host's storage only then:
 * a run keeps it in its own store meanwhile, so each sees the other's
 * writes.
 */
function useTitleSave(host: Host, open: boolean) {
  const store = useRef<SaveStore<FurySave> | null>(null);
  const [shown] = useState(() => signal<FurySave | null>(null));
  const save = useSignal(shown);
  const [problem, setProblem] = useState('');
  useLayoutEffect(() => {
    if (!open) return undefined;
    const { kv, lifecycle } = host.platform;
    const opened = openStore(FURY_SAVE, kv, lifecycle);
    store.current = opened;
    shown.set(opened.read());
    return () => {
      opened.close();
      store.current = null;
    };
  }, [host, open, shown]);
  const write = useCallback(
    (next: FurySave) => {
      const opened = store.current;
      if (opened === null) return;
      setProblem(problemOf(opened.write(next)));
      shown.set(next);
    },
    [shown],
  );
  const close = useCallback(() => store.current?.close(), []);
  return { save, problem, write, close };
}

/** The title's save and how to write it and let it go. */
type TitleSave = ReturnType<typeof useTitleSave>;

/**
 * The page's sound, made on the first tap and kept across runs, mixed as
 * the player chose. The host unlocks the audio device in every gesture.
 */
function useAudio(host: Host) {
  const audio = useRef<FuryAudio | null>(null);
  useEffect(
    () => () => {
      audio.current?.dispose();
      audio.current = null;
    },
    [],
  );
  return useCallback(
    (mix: FuryMix) => {
      const made = audio.current ?? furyAudio(host);
      audio.current = made;
      made.setMix(mix);
      return made;
    },
    [host],
  );
}

/** Where the page is: the title, or a run (null while its first level loads). */
type Screen =
  | { readonly kind: 'title' }
  | {
      readonly kind: 'run';
      readonly plan: Plan;
      readonly audio: FuryAudio;
      readonly run: Run<FuryTypes> | null;
    };

const TITLE: Screen = { kind: 'title' };

/**
 * How a title button starts a run: inside its click the sound is mixed
 * and the title's save lets go; the level loads, then the host plays it.
 */
function useBegin(
  host: Host,
  title: TitleSave,
  wake: (mix: FuryMix) => FuryAudio,
  show: (screen: Screen) => void,
) {
  return (mode: FuryMode) => {
    const save = title.save;
    if (save === null) return;
    const audio = wake(save);
    const start = mode === 'fresh' && save.run ? { ...save, run: null } : save;
    if (start !== save) title.write(start);
    title.close();
    const plan = planRun(mode, start);
    const options = optionsFor(plan.seed, plan.resume, start);
    const clock =
      host.platform.frames instanceof HeldFrames ? 'performance' : 'audio';
    show({ kind: 'run', plan, audio, run: null });
    void prepareFury(audio, options).then((kit) => {
      const run = host.start(furyGame(kit, plan.daily, clock), options);
      shareRun(host, run, kit);
      show({ kind: 'run', plan, audio, run });
    });
  };
}

interface TitleProps {
  title: TitleSave;
  wake: (mix: FuryMix) => FuryAudio;
  onPlay: (mode: FuryMode) => void;
}

/** The title over the page's save; its toggles mix the sound and store the choice. */
function TitlePage({ title, wake, onPlay }: TitleProps) {
  const { save } = title;
  if (save === null) return <main className="fury" />;
  const toggle = (part: 'music' | 'effects') => {
    const next = { ...save, [part]: !save[part] };
    wake(next);
    title.write(next);
  };
  return (
    <main className="fury">
      <FuryTitle
        save={save}
        problem={title.problem}
        onPlay={onPlay}
        onToggle={toggle}
      />
    </main>
  );
}

interface RunProps {
  host: Host;
  screen: Extract<Screen, { kind: 'run' }>;
  onQuit: () => void;
}

/** A run on the page's canvas; Again and Start this level over replay its level from its checkpoint. */
function RunPage({ host, screen, onQuit }: RunProps) {
  const { run, plan } = screen;
  const again = (state: FuryState) =>
    run?.restart(optionsFor(state.seed, state.checkpoint, run.save.get()));
  const quit = () => {
    run?.dispose();
    onQuit();
  };
  return (
    <main className="fury">
      <FuryArena
        host={host}
        run={run}
        daily={plan.daily !== null}
        onAgain={again}
        onRestart={again}
        onQuit={quit}
      />
    </main>
  );
}

/** The brawl on the page's host: the title, and runs, sharing one canvas and one audio device. */
function FuryPage({ host }: { host: Host }) {
  const [screen, setScreen] = useState<Screen>(TITLE);
  const title = useTitleSave(host, screen.kind === 'title');
  const wake = useAudio(host);
  const begin = useBegin(host, title, wake, setScreen);
  if (screen.kind === 'title')
    return <TitlePage title={title} wake={wake} onPlay={begin} />;
  return (
    <RunPage host={host} screen={screen} onQuit={() => setScreen(TITLE)} />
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
