import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from 'react';
import { useTitleSave } from './start/save';
import type { PreparedHost, Run } from '../../../../packages/host/src/index';
import {
  usePreparedHost,
  useSignal,
} from '../../../../packages/react/src/index';
import type { FuryAudio } from '../audio/audio';
import { HeldFrames } from '../debug';
import { createFuryHost, type FuryServices, playingHost } from '../launch';
import type { FuryKit, FuryTypes } from '../game';
import { wireFuryPad } from '../input';
import { FuryKeyboard } from '../keyboard';
import { BackPage, furyBack } from './keyboard/back';
import { KeyboardPage } from './keyboard/context';
import type { FurySave } from '../save/save';
import { furyClock } from '../sim/clock';
import { retryWaiting } from '../sim/retry';
import type { FuryState } from '../sim/types/types';
import { FuryArena, type FuryMatch, shareRun } from './fury-arena';
import { FuryCrash, FuryLoadError } from './fury-crash';
import { reloadNeeded } from '../modules';
import { ButtonAudio } from './paper/button';
import { loadingTicket, type LoadingTicket } from './paper/loading';
import { prepareMoveBook } from './moves/book';
import { FuryTitle } from './fury-title';
import {
  FURY_BOOT,
  loadFight,
  preparedFight,
  useTitlePlan,
} from './title-plan';
import { optionsFor, type FuryPlan } from './selection';

/** A failed launch keeps its original plan, including the seed for a retry. */
type Screen =
  | { readonly kind: 'title' }
  | {
      readonly kind: 'failed';
      readonly plan: FuryPlan;
      readonly reloadHost: PreparedHost | null;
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
  host: PreparedHost,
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
  let Screens: FuryMatch['Screens'];
  let onward: FuryMatch['onward'];
  audio.menu.cancelPendingTheme();
  const loading = () => show({ kind: 'run', plan, match: null, ticket });
  try {
    // A warm opening must claim the title's downloads synchronously. A cold one can show the ticket now.
    const ready = preparedFight(host);
    if (!ready) loading();
    const { live, game } = ready ?? (await loadFight(host));
    const mobile = host.platform.deviceClass === 'mobile';
    const stage = mobile ? live.render.uploads.stageOpening : undefined;
    const preparing = game.prepareFury(
      audio,
      options,
      stage,
      ticket.mark,
      live.render.scope('page'),
      prepareMoveBook,
    );
    if (ready) loading();
    kit = { ...(await preparing), keyboard };
    run = game.startFury(live, options, kit, plan.free, clock, plan.replacing);
    const { art } = kit;
    Screens = game.RunScreens;
    onward = (state, mark) =>
      game.prepareTrip(art, audio, state, mark, prepareMoveBook);
  } catch (error) {
    kit?.art.dispose();
    audio.pin([]);
    const stuck = reloadNeeded(error);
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
    onward,
    Screens,
  };
  show({ kind: 'run', plan, match, ticket });
}

interface RunProps {
  host: PreparedHost;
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
    // A peer can finish the lesson, but Again cannot add a chase the opening never loaded.
    if (state.tutorial !== true) options.tutorial = state.tutorial;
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
  onSystemBack,
  sound,
}: { host: PreparedHost } & Pick<
  FuryServices,
  'prefersReducedData' | 'onSystemBack' | 'sound'
>) {
  const [screen, setScreen] = useState<Screen>(TITLE);
  const { current, toggle, playback } = useTitleSave(
    host,
    screen.kind !== 'run',
    sound,
  );
  const [keyboard] = useState(() => new FuryKeyboard());
  useLayoutEffect(() => keyboard.open(host.platform), [host, keyboard]);
  const starting = useRef(false);
  const [back] = useState(furyBack);
  useLayoutEffect(
    () => onSystemBack?.(() => back.request(starting.current)),
    [back, onSystemBack],
  );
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
        input: host.platform.input,
        lifecycle: host.platform.lifecycle,
        mobile: host.platform.deviceClass === 'mobile',
      }}
    >
      <BackPage value={back}>{content}</BackPage>
    </KeyboardPage>
  );
}

/** The page's host, or what to show while it boots or when the browser cannot draw it. */
function FuryGame({ createPlatform, prepareRenderer, ...page }: FuryServices) {
  const make = useCallback(
    (container: HTMLElement) =>
      createFuryHost(
        container,
        createPlatform,
        prepareRenderer,
        FURY_BOOT.hold === true,
        page.sound?.output,
      ),
    [createPlatform, prepareRenderer, page.sound?.output],
  );
  const host = usePreparedHost(make);
  const active = useSignal(
    host && host !== 'unsupported' ? host.current : null,
  );
  const render = playingHost(active)?.render;
  // Retry requires a fresh owner once device creation or both GPU recoveries fail.
  const broken = useSyncExternalStore(
    (notify) => render?.on('failed', notify) ?? (() => {}),
    () => render?.state === 'failed',
  );
  if (active instanceof Error) throw active;
  if (broken) throw new Error('The renderer could not recover');
  if (host === null) return <main className="fury" />;
  if (host === 'unsupported' || active === 'unsupported')
    return (
      <main className="fury">
        <section className="fury-crash" role="alert">
          <h1>This browser cannot draw the brawl</h1>
          <p>Hind Legs of Fury needs WebGL 2. Try a newer browser.</p>
        </section>
      </main>
    );
  return <FuryPage host={host} {...page} />;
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
