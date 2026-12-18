import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { DeviceClass } from '../../../../packages/core/src/index';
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
import { pauseTip, rankVerdict } from '../content/quips';
import { furyDebug, HeldFrames } from '../debug';
import { FURY_DEBUG, type FuryKit, type FuryTypes, type FuryUi } from '../game';
import { perkDef } from '../sim/gear/perks';
import { perkLevel } from '../sim/types/perk-ids';
import { rerollCost } from '../sim/sim';
import type { FuryState } from '../sim/types/types';
import { SPECIAL_COST } from '../sim/types/special';
import { FuryControls, FuryMadness } from './fury-controls';
import { FuryLoadError } from './fury-crash';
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

/** Milliseconds the death plays out before the results card covers it. */
const DEATH_HOLD = 1500;

/** A live game and the missing pictures, if any, that must arrive before the next fight. */
export interface FuryMatch {
  run: Run<FuryTypes>;
  onward: (state: FuryState) => Promise<unknown> | null;
}

interface ArenaProps {
  host: Host;
  /** The run on screen; null while its level loads. */
  match: FuryMatch | null;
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
function useBanked(run: Run<FuryTypes>) {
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
  return banked;
}

/**
 * True once the death of `state` has played out for DEATH_HOLD on the
 * results screen; each Again starts a new state, so the next death waits
 * its own hold.
 */
function useDeathHeld(
  screen: FuryTypes['screen'] | null,
  state: FuryState | null,
) {
  const [heldFor, setHeldFor] = useState<FuryState | null>(null);
  useEffect(() => {
    if (screen !== 'results') return undefined;
    const timer = setTimeout(() => setHeldFor(state), DEATH_HOLD);
    return () => clearTimeout(timer);
  }, [screen, state]);
  return screen === 'results' && state !== null && heldFor === state;
}

interface PauseProps {
  device: DeviceClass;
  state: FuryState;
  onResume: () => void;
  onRestart: () => void;
  onQuit: () => void;
}

function PauseVeil({ state, device, onResume, onRestart, onQuit }: PauseProps) {
  const [help, setHelp] = useState<'controls' | 'madness' | null>(null);
  const back = () => setHelp(null);
  const resume = useRef<HTMLButtonElement>(null);
  useLayoutEffect(() => resume.current?.focus(), []);
  return (
    <dialog className="fury-veil fury-paused" open aria-label="Paused">
      <h2>Paused</h2>
      <p className="fury-tip">{pauseTip(state.tally.kills)}</p>
      <button
        ref={resume}
        type="button"
        className="fury-button fury-play"
        onClick={onResume}
      >
        Back to the violence
      </button>
      <div className="fury-guides">
        <button
          type="button"
          className="fury-button"
          aria-haspopup="dialog"
          onClick={() => setHelp('controls')}
        >
          Controls
        </button>
        {state.muts.length > 0 && (
          <button
            type="button"
            className="fury-button fury-rules"
            aria-haspopup="dialog"
            onClick={() => setHelp('madness')}
          >
            Madness ×{state.muts.length}
          </button>
        )}
      </div>
      <button type="button" className="fury-button" onClick={onRestart}>
        Start this level over
      </button>
      <button type="button" className="fury-button" onClick={onQuit}>
        Flee to the title
      </button>
      {help === 'controls' && <FuryControls device={device} onBack={back} />}
      {help === 'madness' && (
        <FuryMadness state={state} device={device} onBack={back} />
      )}
    </dialog>
  );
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
      held={offer.map((perk) => perkLevel(state.perks, perk))}
      onPick={(index) => command({ type: 'pick', index })}
      rank={rank}
      news={state.news}
      coins={ui.coins}
      cost={rerollCost(state)}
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

const LOADING = <output className="fury-loading">Sharpening hooves…</output>;

type Crossing = 'open' | 'loading' | { retry: () => void };

function resumeTrip(run: Run<FuryTypes>) {
  const status = run.status.get();
  if (
    status.kind === 'paused' &&
    status.reasons.every((reason) => reason === 'user')
  )
    run.resume();
}

/** Travel has already banked the loot. Hold here if the next opponents are still invisible. */
function cross(
  { run, onward }: FuryMatch,
  state: FuryState,
  publish: (value: Crossing) => void,
) {
  let closed = false;
  const playing = run.status.get().kind === 'running';
  const arrive = () => {
    if (closed) return;
    publish('open');
    if (playing) resumeTrip(run);
  };
  const failed = () => {
    if (!closed) publish({ retry: attempt });
  };
  const attempt = () => {
    const pending = onward(state);
    if (!pending) return arrive();
    if (playing) run.pause();
    publish('loading');
    void pending.then(arrive, failed);
  };
  attempt();
  return () => {
    closed = true;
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
  if (crossing === 'loading') return LOADING;
  return <FuryLoadError onRetry={crossing.retry} onQuit={quit} />;
}

/** What covers the canvas while a run plays: the pause button and menu, the perks, the results. */
function RunScreens(props: ArenaProps & { match: FuryMatch }) {
  const { run } = props.match;
  const status = useSignal(run.status);
  const screen = useSignal(run.screen);
  const ui = useGame(run, whole);
  const banked = useBanked(run);
  const dead = useDeathHeld(screen, ui?.state ?? null);
  const crossing = useCrossing(props.match, ui, props.onQuit);
  failure(status);
  if (ui === null || status?.kind === 'loading') return LOADING;
  if (crossing) return crossing;
  const { state } = ui;
  // A page can come back paused at the loot screen, where no picks can land until Resume.
  if (status?.kind === 'paused')
    return (
      <PauseVeil
        device={props.host.platform.deviceClass}
        state={state}
        onResume={() => run.resume()}
        onRestart={() => props.onRestart(state)}
        onQuit={props.onQuit}
      />
    );
  if (ui.phase === 'pick' && ui.offer.length > 0)
    return <Perks host={props.host} run={run} ui={ui} />;
  if (dead)
    return (
      <FuryResults
        state={state}
        save={banked.now}
        fresh={state.tally.score > banked.before.best}
        daily={props.daily}
        onAgain={() => props.onAgain(state)}
        onTitle={props.onQuit}
      />
    );
  if (ui.phase === 'dead') return null;
  return (
    <button
      type="button"
      className="fury-pause"
      onClick={() => run.pause()}
      aria-label="Pause"
    >
      <TitleGlyph name="pause" />
    </button>
  );
}

/** The playfield: the page's canvas, taking the pads’ presses, and the screens over it. */
export function FuryArena(props: ArenaProps) {
  const { match } = props;
  return (
    <section
      className="fury-arena"
      aria-label="Arena"
      aria-describedby="fury-pads"
    >
      <p id="fury-pads" className="fury-sr">
        Tap either side to kick. Hoof kicks left with A, F, left arrow or left
        click. Land {SPECIAL_COST} kicks to charge Special. Tap Special or press
        W, up arrow or click the mouse wheel to hit both sides. Yeet kicks right
        with S, D, J, right arrow or right click.
      </p>
      <GameViewport host={props.host} className="fury-canvas" />
      {match === null ? LOADING : <RunScreens {...props} match={match} />}
    </section>
  );
}
