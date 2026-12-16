import { useCallback, useEffect, useRef, useState } from 'react';
import type { FurySound } from '../../lib/fury/audio/sound';
import { perkDef, perkLevel, type PerkId } from '../../lib/fury/perks';
import { FurySession } from '../../lib/fury/session';
import { rerollCost } from '../../lib/fury/sim';
import type { Checkpoint, FuryState, Phase, Side } from '../../lib/fury/types';
import { pauseTip } from '../../lib/fury/view/quips';
import { FuryPerks } from './fury-perks';

interface ArenaProps {
  sound: FurySound;
  seed: number;
  tutorial: boolean;
  /** The level to start from, or null for the first. */
  resume: Checkpoint | null;
  /** The rap sheet so far. */
  feats: readonly string[];
  onDead: (state: FuryState) => void;
  /** Called when a level's boss is down and its loot has been picked. */
  onCleared: (state: FuryState) => void;
  /** Called from the pause menu, to start the level being played over. */
  onRestart: (state: FuryState) => void;
  /** Called from the pause menu, to leave for the title. */
  onQuit: () => void;
}

const KEYS: Record<string, Side> = {
  ArrowLeft: -1,
  KeyA: -1,
  KeyF: -1,
  ArrowRight: 1,
  KeyD: 1,
  KeyJ: 1,
};

/** Milliseconds the death plays out before the results card covers it. */
const DEATH_HOLD = 1500;

interface Reactions {
  offer: (perks: PerkId[]) => void;
  cleared: (state: FuryState) => void;
  dead: (state: FuryState) => void;
}

/** Routes the phases the page reacts to. Returns how to cancel a pending death. */
function watchPhases(made: FurySession, on: Reactions) {
  let timer = 0;
  const react: Partial<Record<Phase, () => void>> = {
    pick: () => on.offer([...made.state.offer]),
    travel: () => on.cleared(made.state),
    dead: () => {
      timer = window.setTimeout(() => on.dead(made.state), DEATH_HOLD);
    },
  };
  made.onPhase = (phase) => react[phase]?.();
  return () => window.clearTimeout(timer);
}

function useSession(
  props: ArenaProps,
  host: React.RefObject<HTMLDivElement | null>,
) {
  const [session, setSession] = useState<FurySession | null>(null);
  const [offer, setOffer] = useState<PerkId[]>([]);
  const { sound, seed, tutorial, resume, onDead, onCleared } = props;
  const dead = useRef(onDead);
  const cleared = useRef(onCleared);
  const sheet = useRef(props.feats);
  useEffect(() => {
    dead.current = onDead;
    cleared.current = onCleared;
    sheet.current = props.feats;
  }, [onDead, onCleared, props.feats]);

  useEffect(() => {
    const node = host.current;
    if (!node) return undefined;
    const feats = sheet.current;
    const made = new FurySession(sound, { seed, tutorial, resume, feats });
    const cancel = watchPhases(made, {
      offer: setOffer,
      cleared: (state) => cleared.current(state),
      dead: (state) => dead.current(state),
    });
    void made.mount(node).then(() => {
      made.start();
      setSession(made);
      Reflect.set(window, '__fury', made);
    });
    return () => {
      cancel();
      made.dispose();
    };
  }, [host, sound, seed, tutorial, resume]);

  return { session, offer, setOffer };
}

/** Keyboard kicks, and an automatic pause when the tab is hidden. */
function useControls(session: FurySession | null, onHide: () => void) {
  useEffect(() => {
    if (!session) return undefined;
    const key = (event: KeyboardEvent) => {
      const side = KEYS[event.code];
      if (side === undefined || event.repeat) return;
      event.preventDefault();
      session.tap(side);
    };
    const hide = () => {
      if (document.hidden) onHide();
    };
    window.addEventListener('keydown', key);
    document.addEventListener('visibilitychange', hide);
    return () => {
      window.removeEventListener('keydown', key);
      document.removeEventListener('visibilitychange', hide);
    };
  }, [session, onHide]);
}

function Zones({ onTap }: { onTap: (side: Side) => void }) {
  const tap = (side: Side) => (event: React.PointerEvent) => {
    event.preventDefault();
    onTap(side);
  };
  return (
    <>
      <button
        type="button"
        className="fury-zone fury-zone-left"
        onPointerDown={tap(-1)}
      >
        <span className="fury-sr">Hoof: kick left</span>
      </button>
      <button
        type="button"
        className="fury-zone fury-zone-right"
        onPointerDown={tap(1)}
      >
        <span className="fury-sr">Yeet: kick right</span>
      </button>
    </>
  );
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

/** Pausing, and the two ways out of a run the pause menu offers. */
function usePause(session: FurySession | null, props: ArenaProps) {
  const [paused, setPaused] = useState(false);
  const pause = useCallback(
    (next: boolean) => {
      session?.setPaused(next);
      setPaused(next);
    },
    [session],
  );
  const hide = useCallback(() => pause(true), [pause]);
  const { onRestart } = props;
  const restart = useCallback(() => {
    if (session) onRestart(session.state);
  }, [session, onRestart]);
  const tip = pauseTip(session?.state.tally.kills ?? 0);
  return { paused, pause, hide, restart, tip };
}

/** The playfield: a canvas, two invisible tap zones and the perk picker. */
export function FuryArena(props: ArenaProps) {
  const host = useRef<HTMLDivElement | null>(null);
  const { session, offer, setOffer } = useSession(props, host);
  const { paused, pause, hide, restart, tip } = usePause(session, props);
  useControls(session, hide);
  const pick = (index: number) => {
    session?.pick(index);
    setOffer([]);
  };
  const reroll = () => {
    if (session?.reroll()) setOffer([...session.state.offer]);
  };

  return (
    <section className="fury-arena" aria-label="Arena">
      <div className="fury-canvas" ref={host} />
      {!session && <p className="fury-loading">Sharpening hooves…</p>}
      <Zones onTap={(side) => session?.tap(side)} />
      <button
        type="button"
        className="fury-pause"
        onClick={hide}
        aria-label="Pause"
      >
        II
      </button>
      {paused && (
        <PauseVeil
          tip={tip}
          onResume={() => pause(false)}
          onRestart={restart}
          onQuit={props.onQuit}
        />
      )}
      {offer.length > 0 && (
        <FuryPerks
          offer={offer.map(perkDef)}
          held={offer.map((perk) =>
            perkLevel(session?.state.perks ?? [], perk),
          )}
          onPick={pick}
          rank={session?.state.rank ?? null}
          news={session?.state.news ?? []}
          coins={session?.state.tally.coins ?? 0}
          cost={session ? rerollCost(session.state) : 0}
          onReroll={reroll}
        />
      )}
    </section>
  );
}
