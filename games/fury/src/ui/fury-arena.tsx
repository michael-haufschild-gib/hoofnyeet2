import { LOCAL_POWER, powerFor } from '../local-power';
import { PowerBadge } from './local/power';
import { spokenCap, useKeyLayout } from './keyboard/context';
import { PaperPicture, paperSheets } from './paper/pictures';
import type { FuryPrints } from '../prints';
import { MenuButton } from './paper/button';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
  extendKiln,
  type Host,
  kilnBoot,
  type Run,
  type RunStatus,
} from '../../../../packages/host/src/index';
import {
  GameViewport,
  useCommand,
  useGame,
  useSignal,
} from '../../../../packages/react/src/index';
import { rankVerdict } from '../content/quips';
import { furyDebug, HeldFrames } from '../debug';
import { FURY_DEBUG, type FuryKit, type FuryTypes, type FuryUi } from '../game';
import { holdsFuryCheckpoint } from '../progress';
import { retryCheckpoint } from '../sim/types/career';
import { checkpointOf } from '../sim/fresh';
import { perkDef } from '../sim/gear/perks';
import { nextBribe } from '../sim/gear/loot';
import type { Checkpoint, FuryState } from '../sim/types/types';
import { SPECIAL_COST } from '../sim/types/special';
import { FuryPause } from './fury-pause';
import { FuryLoadError } from './fury-crash';
import {
  FuryLoading,
  type LoadingTicket,
  loadingTicket,
} from './paper/loading';
import { FuryPerks } from './fury-perks';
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
export function shareRun(host: Host, run: Run<FuryTypes>, kit: FuryKit) {
  if (!FURY_DEBUG) return;
  extendKiln((handle) => furyDebug(handle, run, kit, host.platform.frames));
}

/** A live game and the load that holds its next fight at the checkpoint. */
export interface FuryMatch {
  run: Run<FuryTypes>;
  replacing?: Checkpoint | null;
  picture: FuryPrints['get'];
  kit: Pick<FuryKit, 'art' | 'audio' | 'report'>;
  onward: (state: FuryState, mark: () => void) => Promise<unknown>;
}

interface ArenaProps {
  host: Host;
  /** The run on screen; null while its level loads. */
  match: FuryMatch | null;
  ticket: LoadingTicket;
  daily: boolean;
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
function useBanked(match: FuryMatch, daily: boolean, ui: FuryUi | null) {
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
    conflict: useSaveConflict(match, daily, sandbox ? undefined : ui?.state),
    fresh: !sandbox && (ui?.state.tally.score ?? 0) > banked.before.best,
  };
}

/** Start both timers together so a late rematch frame cannot delay the full report. */
function useDeathHeld(
  screen: FuryTypes['screen'] | null,
  state: FuryState | undefined,
  covered: FuryKit['report'],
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

/** The perk screen of a run waiting at its pick. */
function Perks({
  host,
  run,
  ui,
}: {
  host: Host;
  run: Run<FuryTypes>;
  ui: FuryUi;
}) {
  const send = useCommand(run);
  function command(choice: FuryTypes['command']) {
    send(choice);
    const { frames } = host.platform;
    if (FURY_DEBUG && frames instanceof HeldFrames) frames.settleChoice();
  }
  const { state, offer } = ui;
  const rank = state.rank && {
    level: state.stop + 1,
    grade: state.rank,
    verdict: rankVerdict(state, state.rank),
  };
  return (
    <FuryPerks
      offer={offer.map(perkDef)}
      held={state.perks}
      nextStop={state.stop + 1}
      onPick={(index) => command({ type: 'pick', index })}
      rank={rank}
      news={state.news}
      coins={ui.coins}
      bribe={nextBribe(state)}
      rerolls={state.rerolls}
      onReroll={() => command({ type: 'reroll' })}
    />
  );
}

/** A failed run goes to the nearest error boundary (FuryCrash). */
function failure(status: RunStatus | null) {
  if (status?.kind === 'failed')
    throw new Error(`the run failed (${status.error}): ${status.detail}`);
}

type Crossing = 'open' | LoadingTicket | { retry: () => void };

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
    publish({ retry: attempt });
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
  return <FuryLoadError onRetry={crossing.retry} onQuit={quit} />;
}

function useSaveConflict(
  { run, replacing }: FuryMatch,
  daily: boolean,
  state: FuryState | undefined,
) {
  const saved = useSignal(run.save)?.run ?? null;
  const start = state?.checkpoint;
  const dead = state?.phase === 'dead';
  const trip = state?.phase === 'travel' ? state : null;
  return useMemo(() => {
    if (daily || !start) return false;
    // The loot was banked before the road opened.
    const expected = trip
      ? checkpointOf(trip, 'next')
      : dead
        ? retryCheckpoint(start)
        : start;
    return !holdsFuryCheckpoint(saved, expected, replacing);
  }, [daily, start, dead, trip, saved, replacing]);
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

/** What covers the canvas while a run plays: the pause button and menu, the perks, the results. */
function RunScreens(
  props: ArenaProps & { match: FuryMatch; status: RunStatus | null },
) {
  const { run, kit } = props.match;
  const { status } = props;
  const screen = useSignal(run.screen);
  const ui = useGame(run, whole);
  const banked = useBanked(props.match, props.daily, ui);
  const { conflict } = banked;
  const active = conflict ? null : ui;
  const stage = useDeathHeld(screen, active?.state, kit.report);
  const crossing = useCrossing(props.match, active, props.onQuit);
  failure(status);
  if (ui === null) return null;
  if (conflict) return <SaveMoved run={run} onQuit={props.onQuit} />;
  if (crossing) return crossing;
  const { state } = ui;
  // A page can come back paused at the loot screen, where no picks can land until Resume.
  if (status?.kind === 'paused')
    return (
      <FuryPause
        host={props.host}
        kit={props.match.kit}
        state={state}
        onResume={() => run.resume()}
        onRestart={() => props.onRestart(state)}
        onQuit={props.onQuit}
      />
    );
  if (ui.phase === 'pick' && ui.offer.length > 0)
    return <Perks host={props.host} run={run} ui={ui} />;
  if (stage)
    return (
      <FuryResults
        stage={stage}
        state={state}
        save={banked.now}
        fresh={banked.fresh}
        daily={props.daily}
        onAgain={() => props.onAgain(state)}
        onTitle={props.onQuit}
      />
    );
  if (ui.phase === 'dead') return null;
  return (
    <MenuButton
      className="fury-pause"
      onClick={() => run.pause()}
      aria-label="Pause"
    >
      {LOCAL_POWER ? <PowerBadge kit={kit} /> : <TitleGlyph name="pause" />}
    </MenuButton>
  );
}

/** The playfield: the page's canvas, taking the pads’ presses, and the screens over it. */
export function FuryArena(props: ArenaProps) {
  const { match } = props;
  const status = useSignal(match?.run.status ?? null);
  const keys = useKeyLayout(true);
  return (
    <section
      className="fury-arena"
      style={match ? paperSheets(match.picture) : undefined}
      aria-label="Arena"
      aria-describedby="fury-pads"
    >
      <p id="fury-pads" className="fury-sr">
        Tap either side to kick. Hoof kicks left with{' '}
        {keys.L.map(spokenCap).join(', ')} or left click. Land {SPECIAL_COST}{' '}
        kicks to charge Special. Tap Special or press
        {keys.S.map(spokenCap).join(', ')} or click the mouse wheel to hit both
        sides. Yeet kicks right with {keys.R.map(spokenCap).join(', ')} or right
        click. When AUTO fills, kick toward an enemy to fire. Tap Power, press{' '}
        {keys.P.map(spokenCap).join(', ')} or click the blue button to link
        moves. Power with Special keeps your charge.
      </p>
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
