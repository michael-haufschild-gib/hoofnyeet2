import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from 'react';
import { signal } from '../../../../packages/core/src/index';
import type { Host, Run } from '../../../../packages/host/src/index';
import {
  openStore,
  type SaveStore,
  type Platform,
} from '../../../../packages/platform/src/index';
import { useHost, useSignal } from '../../../../packages/react/src/index';
import type { FuryAudio } from '../audio/audio';
import { HeldFrames, holdPlatform } from '../debug';
import {
  createFuryHost,
  furyAudio,
  type FuryKit,
  type FuryTypes,
  prepareFury,
  prepareTrip,
  startFury,
} from '../game';
import { wireFuryPad } from '../input';
import { FuryKeyboard } from '../keyboard';
import { KeyboardPage } from './keyboard/context';
import { FURY_SAVE, type FurySave } from '../save/save';
import { furyClock } from '../sim/clock';
import { retryWaiting } from '../sim/retry';
import type { FuryState } from '../sim/types/types';
import { FuryArena, type FuryMatch, shareRun } from './fury-arena';
import { FuryCrash, FuryLoadError } from './fury-crash';
import { ButtonAudio } from './paper/button';
import { loadingTicket, type LoadingTicket } from './paper/loading';
import { FuryTitle } from './fury-title';
import { FURY_BOOT, useTitlePlan } from './title-plan';
import { optionsFor, type FuryPlan } from './selection';

/** The app owns device choice and the policy for speculative downloads. */
export interface FuryServices {
  readonly createPlatform: (container: HTMLElement) => Platform;
  readonly prefersReducedData: () => boolean;
}

/** The slot takes ownership of the device only when it has a host. */
async function createPageHost(
  container: HTMLElement,
  create: FuryServices['createPlatform'],
) {
  const page = create(container);
  let host: Host | 'unsupported' = 'unsupported';
  try {
    host = await createFuryHost(
      container,
      FURY_BOOT.hold === true ? holdPlatform(page) : page,
    );
    return host;
  } finally {
    if (host === 'unsupported') page.dispose();
  }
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
    const unbind = host.platform.input.onGesture(audio.menu.gesture);
    const stop = opened.external((save) => display(save));
    return () => {
      unbind();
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
  | {
      readonly kind: 'failed';
      readonly plan: FuryPlan;
      readonly reloadHost: Host | null;
    }
  | {
      readonly kind: 'run';
      readonly plan: FuryPlan;
      readonly match: FuryMatch | null;
      readonly ticket: LoadingTicket;
    };

const TITLE: Screen = { kind: 'title' };

/**
 * Leave an existing checkpoint in place until the new run actually banks
 * progress. An abandoned start or a missing picture costs no levels.
 */
async function begin(
  host: Host,
  keyboard: FuryKeyboard,
  plan: FuryPlan,
  save: FurySave,
  audio: FuryAudio,
  show: (screen: Screen) => void,
) {
  const options = optionsFor(plan, save, FURY_BOOT.seed);
  const clock =
    host.platform.frames instanceof HeldFrames ? 'performance' : 'audio';
  const ticket = loadingTicket(plan.resume?.stop ?? 0, 'launch');
  let kit: FuryKit | null = null;
  let run: Run<FuryTypes>;
  try {
    // The run claims the opening before any title cleanup can cancel it.
    const mobile = host.platform.deviceClass === 'mobile';
    const stage = mobile ? host.render.uploads.stageOpening : undefined;
    const preparing = prepareFury(
      audio,
      options,
      stage,
      ticket.mark,
      host.render.scope('page'),
    );
    show({ kind: 'run', plan, match: null, ticket });
    kit = { ...(await preparing), keyboard };
    run = startFury(host, options, kit, plan.free, clock, plan.replacing);
  } catch (error) {
    kit?.art.dispose();
    audio.pin([]);
    // A browser can cache a rejected static dependency across dynamic retries.
    const stuck = error instanceof Error && error.name === 'ChunkLoadError';
    show({ kind: 'failed', plan, reloadHost: stuck ? host : null });
    return;
  }
  shareRun(host, run, kit);
  const { art } = kit;
  const match: FuryMatch = {
    run,
    replacing: plan.replacing,
    picture: art.prints.get,
    kit,
    onward: (state, mark) => prepareTrip(art, audio, state, mark),
  };
  show({ kind: 'run', plan, match, ticket });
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
  const [ticket, setTicket] = useState(screen.ticket);
  const again = (state: FuryState) => {
    if (!run || run.ui.get()?.state !== state || retryWaiting(state)) return;
    if (run.status.get().kind === 'loading') return;
    const options = optionsFor(
      { ...plan, seed: state.seed, resume: state.checkpoint },
      run.save.get(),
    );
    if (state.phase === 'dead') options.retry = 'death';
    else options.restarted = furyClock(state);
    setTicket(loadingTicket(state.stop, 'again'));
    run.restart(options);
  };
  const quit = () => {
    run?.dispose();
    onQuit();
  };
  return (
    <FuryArena
      host={host}
      match={match}
      ticket={ticket}
      free={plan.free}
      onAgain={again}
      onRestart={again}
      onQuit={quit}
    />
  );
}

/** The brawl on the page's host: the title, and runs, sharing one canvas and one audio device. */
function FuryPage({
  host,
  prefersReducedData,
}: { host: Host } & Pick<FuryServices, 'prefersReducedData'>) {
  const [screen, setScreen] = useState<Screen>(TITLE);
  const { current, toggle } = useTitleSave(host, screen.kind !== 'run');
  const playback = useSignal(current?.audio.menu.status ?? null);
  const [keyboard] = useState(() => new FuryKeyboard());
  useLayoutEffect(() => keyboard.open(host.platform), [host, keyboard]);
  const starting = useRef(false);
  const bindPad = useCallback(
    (root: HTMLElement | null) =>
      wireFuryPad(host.platform.input, root, keyboard.pad),
    [host, keyboard],
  );
  const { select, launch, release } = useTitlePlan(
    host,
    screen.kind === 'title' ? current : null,
    prefersReducedData,
  );
  // Retry needs a new host once both GPU recoveries have failed.
  const broken = useSyncExternalStore(
    (notify) => host.render.on('failed', notify),
    () => host.render.state === 'failed',
  );
  if (broken) throw new Error('The renderer could not recover');
  if (!current || !playback) return <main className="fury" />;
  const { audio, save, problem } = current;
  const quit = () => setScreen(TITLE);
  const start = (plan: FuryPlan) => {
    if (starting.current) return;
    starting.current = true;
    void begin(host, keyboard, plan, save, audio, setScreen).finally(() => {
      starting.current = false;
    });
    release();
  };
  const content = (
    <ButtonAudio value={audio.menu}>
      <main className="fury" ref={bindPad}>
        {screen.kind === 'run' ? (
          <RunPage host={host} screen={screen} onQuit={quit} />
        ) : screen.kind === 'failed' ? (
          <FuryLoadError
            reloadHost={screen.reloadHost}
            onRetry={() => start(screen.plan)}
            onQuit={quit}
          />
        ) : (
          <FuryTitle
            save={save}
            host={host}
            audio={audio}
            problem={problem}
            playback={playback}
            onSelect={select}
            onPlay={(mode) => start(launch(mode, save))}
            onToggle={toggle}
          />
        )}
      </main>
    </ButtonAudio>
  );
  return (
    <KeyboardPage
      value={{
        keyboard,
        lifecycle: host.platform.lifecycle,
        mobile: host.platform.deviceClass === 'mobile',
      }}
    >
      {content}
    </KeyboardPage>
  );
}

/** The page's host, or what to show while it boots or when the browser cannot draw it. */
function FuryGame({ createPlatform, prefersReducedData }: FuryServices) {
  const make = useCallback(
    (container: HTMLElement) => createPageHost(container, createPlatform),
    [createPlatform],
  );
  const host = useHost(make);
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
  return <FuryPage host={host} prefersReducedData={prefersReducedData} />;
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
export function FuryApp(services: FuryServices) {
  useShopFront();
  return (
    <FuryCrash>
      <FuryGame {...services} />
    </FuryCrash>
  );
}
