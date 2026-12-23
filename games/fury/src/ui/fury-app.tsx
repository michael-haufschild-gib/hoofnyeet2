import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from 'react';
import { createScope, type Scope } from '../../../../packages/core/src/index';
import { useTitleSave } from './start/save';
import type { PreparedHost, Run } from '../../../../packages/host/src/index';
import {
  usePreparedHost,
  useSignal,
} from '../../../../packages/react/src/index';
import type { FuryAudio } from '../audio/audio';
import { HeldFrames } from '../debug';
import {
  followFuryActivity,
  createFuryHost,
  type FuryServices,
  playingHost,
} from '../launch';
import type { FuryKit, FuryTypes } from '../game';
import { wireFuryPad } from '../input';
import { FuryKeyboard } from '../keyboard';
import { BackPage, furyBack } from './keyboard/back';
import { KeyboardPage } from './keyboard/context';
import type { FurySave } from '../save/save';
import {
  FuryRunPage,
  type FuryMatch,
  type FuryRunScreen,
  shareRun,
} from './fury-arena';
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
  | FuryRunScreen;

const TITLE: Screen = { kind: 'title' };

async function prepareOpening(
  host: PreparedHost,
  audio: FuryAudio,
  options: ReturnType<typeof optionsFor>,
  plan: FuryPlan,
  ticket: LoadingTicket,
  launch: Scope,
  loading: () => void,
) {
  // A warm opening must claim the title's downloads synchronously. A cold one can show the ticket now.
  const ready = preparedFight(host);
  if (!ready) loading();
  const { live, game } = ready ?? (await loadFight(host));
  if (launch.disposed) return;
  const page = live.render.scope('page');
  launch.onDispose(page.onDispose(() => launch.dispose()));
  const mobile = host.platform.deviceClass === 'mobile';
  const stage = mobile ? live.render.uploads.stageOpening : undefined;
  if (plan.watch) audio.watchOpening(launch);
  const broadcast = plan.watch ? import('./start/broadcast') : undefined;
  const preparing = game.prepareFury(
    audio,
    options,
    stage,
    ticket.mark,
    launch,
    { guide: prepareMoveBook, broadcast },
  );
  if (ready) loading();
  const prepared = await preparing;
  return { live, game, demo: broadcast ? await broadcast : null, prepared };
}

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
  launch: Scope,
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
    const opening = await prepareOpening(
      host,
      audio,
      options,
      plan,
      ticket,
      launch,
      loading,
    );
    if (!opening) return;
    const { live, game, demo, prepared } = opening;
    kit = { ...prepared, keyboard };
    if (launch.disposed) return kit.art.dispose();
    run = game.startFury(
      live,
      options,
      kit,
      plan.free,
      clock,
      plan.replacing,
      demo?.createFurySpectator,
    );
    const { art } = kit;
    Screens = demo?.WatchScreens ?? game.RunScreens;
    onward = (state, mark) =>
      game.prepareTrip(art, audio, state, mark, prepareMoveBook);
  } catch (error) {
    kit?.art.dispose();
    if (launch.disposed) return;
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

function useRunLaunch(
  host: PreparedHost,
  keyboard: FuryKeyboard,
  screen: Screen,
  setScreen: (screen: Screen) => void,
  onSystemBack: FuryServices['onSystemBack'],
) {
  const canStop = screen.kind === 'run' && screen.plan.watch;
  const starting = useRef<Scope | null>(null);
  useLayoutEffect(() => () => starting.current?.dispose(), []);
  const [back] = useState(furyBack);
  useLayoutEffect(
    () =>
      onSystemBack?.(() => back.request(!canStop && starting.current !== null)),
    [back, canStop, onSystemBack],
  );
  const leave = (audio: FuryAudio) => {
    if (starting.current) audio.pin([]);
    starting.current?.dispose();
    starting.current = null;
    setScreen(TITLE);
  };
  const open = (
    plan: FuryPlan,
    save: FurySave,
    audio: FuryAudio,
    release: () => void,
  ) => {
    if (starting.current) return;
    const attempt = createScope('launch');
    starting.current = attempt;
    void begin(host, keyboard, plan, save, audio, setScreen, attempt).finally(
      () => {
        if (starting.current === attempt) starting.current = null;
        attempt.dispose();
      },
    );
    release();
  };
  return { back, open, leave };
}

function useActivity(screen: Screen, onActivity: FuryServices['onActivity']) {
  useEffect(() => {
    if (!onActivity) return;
    if (screen.kind !== 'run') return onActivity('title', 0);
    if (screen.match)
      return followFuryActivity(
        screen.match.run,
        screen.plan.watch === true,
        onActivity,
      );
  }, [screen, onActivity]);
}

/** The brawl on the page's host: the title, and runs, sharing one canvas and one audio device. */
function FuryPage({
  host,
  prefersReducedData,
  onSystemBack,
  sound,
  onActivity,
}: { host: PreparedHost } & Pick<
  FuryServices,
  'prefersReducedData' | 'onSystemBack' | 'sound' | 'onActivity'
>) {
  const [screen, setScreen] = useState<Screen>(TITLE);
  useActivity(screen, onActivity);
  const { current, toggle, playback } = useTitleSave(
    host,
    screen.kind !== 'run',
    sound,
  );
  const [keyboard] = useState(() => new FuryKeyboard());
  useLayoutEffect(() => keyboard.open(host.platform), [host, keyboard]);
  const { back, open, leave } = useRunLaunch(
    host,
    keyboard,
    screen,
    setScreen,
    onSystemBack,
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
  const quit = () => leave(audio);
  const start = (plan: FuryPlan) => open(plan, save, audio, release);
  const content = (
    <ButtonAudio value={audio.menu}>
      <main className="fury" ref={bindPad}>
        {screen.kind === 'run' ? (
          <FuryRunPage host={host} screen={screen} onQuit={quit} />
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
