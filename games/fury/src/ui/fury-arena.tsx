import { useNewMove } from './moves/unlock';
import { LOCAL_POWER, powerFor } from '../local-power';
import { PowerBadge } from './local/power';
import { PadDescription } from './keyboard/description';
import { useArenaBack } from './keyboard/back';
import { powerAvailable } from '../sim/types/footwork';
import { PaperPicture, paperSheets } from './paper/pictures';
import type { FuryPrints } from '../prints';
import { MenuButton } from './paper/button';
import {
  type ReactNode,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  extendKiln,
  type PreparedHost,
  kilnBoot,
  type Run,
  type RunStatus,
} from '../../../../packages/host/src/index';
import {
  GameViewport,
  useGame,
  useSignal,
} from '../../../../packages/react/src/index';
import { furyDebug } from '../debug';
import { FURY_DEBUG } from '../launch';
import type { FuryKit, FuryTypes, FuryUi } from '../game';
import { holdsFuryCheckpoint } from '../progress';
import { retryCheckpoint } from '../sim/types/career';
import { checkpointOf } from '../sim/fresh';
import type { FuryPlan } from './selection';
import type { FuryState } from '../sim/types/types';
import { FuryPause } from './fury-pause';
import { FuryLoadError } from './fury-crash';
import {
  FuryLoading,
  type LoadingTicket,
  loadingTicket,
} from './paper/loading';
import { FuryFinishBoard } from './fury-stats';
import { OfferPerks } from './fury-perks';
import { FuryResults } from './fury-results';
import { TitleGlyph } from './fury-title-art';

/** Read from window.__kilnBoot, DEV and e2e only: how the page plays its runs. */
export interface FuryBoot {
  /** Replaces the seed the title picked. */
  seed?: number;
  /** Holds the page's frames for seekTick instead of running them. */
  hold?: boolean;
}

/** The boot request of a DEV or e2e page; none in production. */
export function readBoot(): FuryBoot {
  if (!FURY_DEBUG) return {};
  const boot = kilnBoot();
  if (typeof boot !== 'object' || boot === null) return {};
  const seed: unknown = Reflect.get(boot, 'seed');
  const hold = Reflect.get(boot, 'hold') === true;
  return typeof seed === 'number' ? { seed, hold } : { hold };
}

/** DEV and e2e: Fury's part of window.__kiln, which the host has just set for `run`. */
export function shareRun(
  host: PreparedHost,
  run: Run<FuryTypes>,
  kit: FuryKit,
) {
  if (!FURY_DEBUG) return;
  extendKiln((handle) => furyDebug(handle, run, kit, host.platform.frames));
}

/** A live game and the load that holds its next fight at the checkpoint. */
export interface FuryMatch {
  run: Run<FuryTypes>;
  replacing?: FuryPlan['replacing'];
  picture: FuryPrints['get'];
  kit: Pick<FuryKit, 'art' | 'audio' | 'covered' | 'parked'>;
  onward: (state: FuryState, mark: () => void) => Promise<unknown>;
}

interface ArenaProps {
  host: PreparedHost;
  /** The run on screen; null while its level loads. */
  match: FuryMatch | null;
  ticket: LoadingTicket;
  free: boolean;
  /** From the results: the level that killed the pony, once more. */
  onAgain: (state: FuryState) => void;
  /** From the pause menu: the level being played, from its start. */
  onRestart: (state: FuryState) => void;
  /** To the title. */
  onQuit: () => void;
}

/** The snapshot itself: the screens pick what they show from it. */
function whole(ui: FuryUi) {
  return ui;
}

/** The save before its latest banking, and now: a death's record is the score against the one before. */
function useBanked(match: FuryMatch, free: boolean, ui: FuryUi | null) {
  const { run, kit } = match;
  const [banked, setBanked] = useState(() => ({
    before: run.save.get(),
    now: run.save.get(),
  }));
  useEffect(
    () =>
      run.save.subscribe((next) =>
        setBanked((old) => ({ before: old.now, now: next })),
      ),
    [run],
  );
  const sandbox = LOCAL_POWER && powerFor(kit)?.unranked === true;
  return {
    now: banked.now,
    conflict: useSaveConflict(match, free, sandbox ? undefined : ui?.state),
    fresh:
      !free && !sandbox && (ui?.state.tally.score ?? 0) > banked.before.best,
  };
}

/** Start both timers together so a late rematch frame cannot delay the full report. */
function useDeathHeld(
  screen: FuryTypes['screen'] | null,
  state: FuryState | undefined,
  covered: FuryKit['covered'],
) {
  const [shown, show] = useState<{
    state: FuryState;
    stage: 'again' | 'report';
  } | null>(null);
  useLayoutEffect(() => {
    if (screen !== 'results' || !state) return undefined;
    const again = setTimeout(() => show({ state, stage: 'again' }), 350);
    const report = setTimeout(() => show({ state, stage: 'report' }), 1500);
    return () => {
      clearTimeout(again);
      clearTimeout(report);
    };
  }, [screen, state]);
  const stage =
    screen === 'results' && shown && shown.state === state ? shown.stage : null;
  useLayoutEffect(() => {
    if (stage !== 'report' || !state) return undefined;
    covered.set(state);
    return () => covered.set(null);
  }, [covered, state, stage]);
  return stage;
}

/** A failed run goes to the nearest error boundary (FuryCrash). */
function failure(status: RunStatus | null) {
  if (status?.kind === 'failed')
    throw new Error(`the run failed (${status.error}): ${status.detail}`);
}

type Crossing =
  | 'open'
  | LoadingTicket
  | { retry: () => void; ready: () => boolean };

/** Travel banks the loot first. Keep the same crossing on a failed load or retry. */
function cross(
  { run, onward }: FuryMatch,
  state: FuryState,
  publish: (value: Crossing) => void,
) {
  let request: 'ready' | 'pending' | 'closed' = 'ready';
  let trip: 'travel' | 'retry' = 'travel';
  const arrive = () => {
    if (request !== 'pending') return;
    request = 'closed';
    publish('open');
    run.resume('loading');
  };
  const failed = () => {
    if (request !== 'pending') return;
    request = 'ready';
    publish({ retry: attempt, ready: () => request === 'ready' });
  };
  const attempt = () => {
    if (request !== 'ready') return;
    request = 'pending';
    const ticket = loadingTicket(state.stop + 1, trip);
    trip = 'retry';
    const pending = onward(state, ticket.mark);
    run.pause('loading');
    publish(ticket);
    void pending.then(arrive, failed);
  };
  attempt();
  return () => {
    request = 'closed';
  };
}

function useCrossing(match: FuryMatch, ui: FuryUi | null, quit: () => void) {
  const [crossing, setCrossing] = useState<Crossing>('open');
  const trip = ui?.phase === 'travel' ? ui.state : null;
  useLayoutEffect(() => {
    if (!trip) return undefined;
    return cross(match, trip, setCrossing);
  }, [match, trip]);
  if (!trip || crossing === 'open') return null;
  if (!('retry' in crossing)) return <FuryLoading ticket={crossing} />;
  // A retry can be in flight before React replaces the failure sheet.
  const leave = () => crossing.ready() && quit();
  return <FuryLoadError onRetry={crossing.retry} onQuit={leave} />;
}

function useSaveConflict(
  { run, kit, replacing }: FuryMatch,
  free: boolean,
  state: FuryState | undefined,
) {
  const saved = useSignal(run.save)?.run ?? null;
  const start = state?.checkpoint;
  const dead = state?.phase === 'dead';
  const trip = state?.phase === 'travel' ? state : null;
  return useMemo(() => {
    if (free || !start) return false;
    // The loot was banked before the road opened.
    const expected = trip
      ? checkpointOf(trip, 'next')
      : dead
        ? retryCheckpoint(start)
        : start;
    return !holdsFuryCheckpoint(saved, expected, replacing, false, kit.parked);
  }, [free, start, dead, trip, saved, replacing, kit]);
}

function SaveMoved({
  run,
  onQuit,
}: {
  run: Run<FuryTypes>;
  onQuit: () => void;
}) {
  const back = useRef<HTMLButtonElement>(null);
  useLayoutEffect(() => {
    const status = run.status.get();
    // A wait for pictures alone keeps the music playing.
    if (
      status.kind === 'running' ||
      (status.kind === 'paused' && status.reasons.every((r) => r === 'loading'))
    )
      run.pause();
    back.current?.focus();
  }, [run]);
  return (
    <section className="fury-crash" role="alert" data-kiln-arrows="">
      <TitleGlyph name="lock" />
      <h1>Hold your horses!</h1>
      <p>Your save changed elsewhere. This ride won’t overwrite it.</p>
      <MenuButton ref={back} className="fury-button fury-play" onClick={onQuit}>
        Back to the title
      </MenuButton>
    </section>
  );
}

function ArenaHud({
  match,
  ui,
  ticket,
}: {
  match: FuryMatch;
  ui: FuryUi;
  ticket: ReactNode;
}) {
  const { run, kit } = match;
  return (
    <>
      <MenuButton
        className="fury-pause"
        onClick={() => run.pause()}
        aria-label="Pause"
      >
        {LOCAL_POWER && powerAvailable(ui.state.stop) ? (
          <PowerBadge kit={kit} />
        ) : (
          <TitleGlyph name="pause" />
        )}
      </MenuButton>
      {ui.verdict && <FuryFinishBoard state={ui.state} ticket={ticket} />}
    </>
  );
}

/** What covers the canvas while a run plays: the pause button and menu, the perks, the results. */
function RunScreens(
  props: ArenaProps & { match: FuryMatch; status: RunStatus | null },
) {
  const { run, kit } = props.match;
  const { status } = props;
  const screen = useSignal(run.screen);
  const ui = useGame(run, whole);
  const banked = useBanked(props.match, props.free, ui);
  const { conflict } = banked;
  const active = conflict ? null : ui;
  const stage = useDeathHeld(screen, active?.state, kit.covered);
  const crossing = useCrossing(props.match, active, props.onQuit);
  const { card, ticket, dismiss } = useNewMove({
    host: props.host,
    run,
    kit,
    status,
    ui: active,
  });
  useArenaBack(run, status, stage, conflict, props.onQuit, dismiss);
  failure(status);
  if (ui === null) return null;
  if (conflict) return <SaveMoved run={run} onQuit={props.onQuit} />;
  if (crossing) return crossing;
  if (card) return card;
  const { state } = ui;
  // A page can come back paused at the loot screen, where no picks can land until Resume.
  if (status?.kind === 'paused')
    return (
      <FuryPause
        free={props.free}
        host={props.host}
        kit={props.match.kit}
        state={state}
        onResume={() => run.resume()}
        onRestart={() => props.onRestart(state)}
        onQuit={props.onQuit}
      />
    );
  if (ui.phase === 'pick' && ui.offer.length > 0)
    return (
      <OfferPerks
        free={props.free}
        covered={kit.covered}
        award={ticket}
        host={props.host}
        run={run}
        ui={ui}
      />
    );
  if (stage)
    return (
      <FuryResults
        stage={stage}
        state={state}
        save={banked.now}
        fresh={banked.fresh}
        free={props.free}
        onAgain={() => props.onAgain(state)}
        onTitle={props.onQuit}
      />
    );
  if (ui.phase === 'dead') return null;
  return <ArenaHud match={props.match} ui={ui} ticket={ticket} />;
}

/** The playfield: the page's canvas, taking the pads’ presses, and the screens over it. */
export function FuryArena(props: ArenaProps) {
  const { match } = props;
  const status = useSignal(match?.run.status ?? null);
  return (
    <section
      className="fury-arena"
      style={match ? paperSheets(match.picture) : undefined}
      aria-label="Arena"
      aria-describedby="fury-pads"
    >
      <PadDescription run={match?.run ?? null} />
      <GameViewport host={props.host} className="fury-canvas" />
      {match === null ||
      status?.kind === 'loading' ||
      status?.kind === 'booting' ? (
        <FuryLoading ticket={props.ticket} />
      ) : (
        <PaperPicture value={match.picture}>
          <RunScreens {...props} match={match} status={status} />
        </PaperPicture>
      )}
    </section>
  );
}
