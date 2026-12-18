import { useEffect, useState } from 'react';
import type { Host, Run, RunStatus } from '../../../../packages/host/src/index';
import {
  GameViewport,
  useCommand,
  useGame,
  useSignal,
} from '../../../../packages/react/src/index';
import type { FurySound } from '../audio/sound';
import { pauseTip } from '../content/quips';
import { furyDebug } from '../debug';
import { FURY_DEBUG, type FuryKit, type FuryTypes, type FuryUi } from '../game';
import { perkDef, perkLevel } from '../sim/gear/perks';
import { rerollCost } from '../sim/sim';
import type { FuryState } from '../sim/types/types';
import { FuryPerks } from './fury-perks';
import { FuryResults } from './fury-results';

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
  const boot: unknown = Reflect.get(window, '__kilnBoot');
  if (typeof boot !== 'object' || boot === null) return {};
  const seed: unknown = Reflect.get(boot, 'seed');
  const hold = Reflect.get(boot, 'hold') === true;
  return typeof seed === 'number' ? { seed, hold } : { hold };
}

/** DEV and e2e: Fury's part of window.__kiln, which the host has just set for `run`. */
export function shareRun(host: Host, run: Run<FuryTypes>, kit: FuryKit) {
  if (!FURY_DEBUG) return;
  const handle = window.__kiln;
  if (handle)
    Object.assign(handle, furyDebug(handle, run, kit, host.platform.frames));
}

/** Milliseconds the death plays out before the results card covers it. */
const DEATH_HOLD = 1500;

interface ArenaProps {
  host: Host;
  /** The run on screen; null while its level loads. */
  run: Run<FuryTypes> | null;
  sound: FurySound;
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

/** The sound pauses while the run is paused, whoever paused it, and plays on with it. */
function useSoundFollows(run: Run<FuryTypes>, sound: FurySound) {
  useEffect(
    () =>
      run.status.subscribe((status) => {
        void (status.kind === 'paused' ? sound.pause() : sound.resume());
      }),
    [run, sound],
  );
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
  /** One line of advice to read while nothing is trying to kill you. */
  tip: string;
  onResume: () => void;
  onRestart: () => void;
  onQuit: () => void;
}

function PauseVeil({ tip, onResume, onRestart, onQuit }: PauseProps) {
  return (
    <div className="fury-veil fury-paused">
      <h2>Paused</h2>
      <p className="fury-tip">Tip: {tip}</p>
      <button
        type="button"
        className="fury-button fury-play"
        onClick={onResume}
      >
        Back to the violence
      </button>
      <button type="button" className="fury-button" onClick={onRestart}>
        Start this level over
      </button>
      <button type="button" className="fury-button" onClick={onQuit}>
        Flee to the title
      </button>
    </div>
  );
}

/** The perk screen of a run waiting at its pick. */
function Perks({ run, ui }: { run: Run<FuryTypes>; ui: FuryUi }) {
  const command = useCommand(run);
  const { state, offer } = ui;
  return (
    <FuryPerks
      offer={offer.map(perkDef)}
      held={offer.map((perk) => perkLevel(state.perks, perk))}
      onPick={(index) => command({ type: 'pick', index })}
      rank={state.rank}
      news={state.news}
      coins={ui.coins}
      cost={rerollCost(state)}
      onReroll={() => command({ type: 'reroll' })}
    />
  );
}

/** A failed run goes to the nearest error boundary (FuryCrash). */
function failure(status: RunStatus | null) {
  if (status?.kind === 'failed')
    throw new Error(`the run failed (${status.error}): ${status.detail}`);
}

/** What covers the canvas while a run plays: the pause button and menu, the perks, the results. */
function RunScreens(props: ArenaProps & { run: Run<FuryTypes> }) {
  const { run, sound } = props;
  const status = useSignal(run.status);
  const screen = useSignal(run.screen);
  const ui = useGame(run, whole);
  const banked = useBanked(run);
  const dead = useDeathHeld(screen, ui?.state ?? null);
  useSoundFollows(run, sound);
  failure(status);
  if (ui === null || status?.kind === 'loading')
    return <p className="fury-loading">Sharpening hooves…</p>;
  const { state } = ui;
  return (
    <>
      <button
        type="button"
        className="fury-pause"
        onClick={() => run.pause()}
        aria-label="Pause"
      >
        II
      </button>
      {status?.kind === 'paused' && (
        <PauseVeil
          tip={pauseTip(state.tally.kills)}
          onResume={() => run.resume()}
          onRestart={() => props.onRestart(state)}
          onQuit={props.onQuit}
        />
      )}
      {ui.phase === 'pick' && ui.offer.length > 0 && (
        <Perks run={run} ui={ui} />
      )}
      {dead && (
        <FuryResults
          state={state}
          save={banked.now}
          fresh={state.tally.score > banked.before.best}
          daily={props.daily}
          onAgain={() => props.onAgain(state)}
          onTitle={props.onQuit}
        />
      )}
    </>
  );
}

/** The playfield: the page's canvas, taking both pads' presses, and the screens over it. */
export function FuryArena(props: ArenaProps) {
  const { run } = props;
  return (
    <section
      className="fury-arena"
      aria-label="Arena"
      aria-describedby="fury-pads"
    >
      <p id="fury-pads" className="fury-sr">
        Hoof: kick left with the left half of the screen, A, F or the left
        arrow. Yeet: kick right with the right half, D, J or the right arrow.
      </p>
      <GameViewport host={props.host} className="fury-canvas" />
      {run === null ? (
        <p className="fury-loading">Sharpening hooves…</p>
      ) : (
        <RunScreens {...props} run={run} />
      )}
    </section>
  );
}
