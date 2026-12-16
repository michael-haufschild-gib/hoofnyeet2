import { useCallback, useEffect, useRef, useState } from 'react';
import { Sprite, type Container, type Texture } from 'pixi.js';
import type { FurySound } from '../../lib/fury/audio/sound';
import { blankFury } from '../../lib/fury/fresh';
import { perkDef, perkLevel, type PerkId } from '../../lib/fury/perks';
import { FurySession } from '../../lib/fury/session';
import { rerollCost } from '../../lib/fury/sim';
import { STEP } from '../../lib/fury/tuning';
import type { Checkpoint, FuryState, Phase, Side } from '../../lib/fury/types';
import { FACES, FuryArt } from '../../lib/fury/view/art';
import { PonyView } from '../../lib/fury/view/pony-view';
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

/** DEV and e2e builds put the run on window.__fury; production drops the code. */
const DEBUG = import.meta.env.DEV || import.meta.env.MODE === 'e2e';

/** Read from window.__furyBoot, DEV and e2e only: how every run starts. */
export interface FuryBoot {
  /** Replaces the seed the title picked. */
  seed?: number;
  /** Holds each run at tick 0 for seekTick instead of starting its clock. */
  hold?: boolean;
}

function readBoot(): FuryBoot {
  const boot: unknown = Reflect.get(window, '__furyBoot');
  if (typeof boot !== 'object' || boot === null) return {};
  const seed: unknown = Reflect.get(boot, 'seed');
  const hold = Reflect.get(boot, 'hold') === true;
  return typeof seed === 'number' ? { seed, hold } : { hold };
}

/** Rig parts in PonyView's draw order, which follows the far wing. */
const PONY_PARTS = 'tail backLeg1 frontLeg1 torso backLeg2 frontLeg2 head';

/** Kicks the pose trace plays: low and to the left, then high and right. */
const TRACE_KICKS = [
  { frame: 30, side: -1, grade: 'good', y: 0 },
  { frame: 60, side: 1, grade: 'perfect', y: 120 },
] as const;

function textureNames(art: FuryArt) {
  const names = new Map<Texture, string>();
  for (const name of ['torso', 'head', 'offended-head', 'tail', 'straightLeg'])
    names.set(art.get('/art/sprites/' + name + '.webp'), name);
  for (const face of FACES) names.set(art.face(face), 'face:' + face);
  return names;
}

function poseOf(part: Container | undefined, names: Map<Texture, string>) {
  if (!(part instanceof Sprite)) throw new Error('PonyView changed its rig');
  const { x, y, rotation, width, height } = part;
  return [x, y, rotation, width, height, names.get(part.texture) ?? '?'];
}

/**
 * A fresh pony off stage, posed every 1/60 s for 1.5 s: at rest, then along
 * the two TRACE_KICKS curves. Per frame: the view's facing scale, the rig as
 * [x, y, rotation, scaleX, scaleY] and each part as [x, y, rotation, width,
 * height, texture]. Recorded in tests/fixtures/pony-pose-trace.json.
 */
async function poseTrace() {
  const art = new FuryArt();
  await art.prepareCommon();
  const pony = new PonyView(art);
  const rig = pony.view.children[0];
  if (!rig) throw new Error('PonyView changed its rig');
  const s = blankFury({ seed: 1 });
  const names = textureNames(art);
  const frames = [];
  for (let frame = 0; frame < 90; frame += 1) {
    s.step = frame * 2;
    s.time = s.step * STEP;
    const kick = TRACE_KICKS.find((entry) => entry.frame === frame);
    if (kick) {
      const { side, grade, y } = kick;
      s.pony.aim = side;
      s.pony.lastKick = { at: s.time, side, grade, y };
    }
    pony.update(s, s.time, 1 / 60, 1);
    const parts = rig.children.slice(1);
    const posed = PONY_PARTS.split(' ').map((name, i) => [
      name,
      poseOf(parts[i], names),
    ]);
    const { x, y, rotation, scale } = rig;
    const at = {
      t: s.time,
      facing: pony.view.scale.x,
      rig: [x, y, rotation, scale.x, scale.y],
    };
    frames.push({ ...at, parts: Object.fromEntries(posed) });
  }
  pony.view.destroy({ children: true });
  art.dispose();
  return {
    dt: 1 / 60,
    zoom: 1,
    grid: { ...s.grid },
    kicks: TRACE_KICKS,
    frames,
  };
}

/** What `window.__fury.poseTrace()` returns; see poseTrace above. */
export type PoseTrace = Awaited<ReturnType<typeof poseTrace>>;

/** A logged tap, as InputLog format 1 writes it. Perks are picked on the page. */
export type FuryTap = 'L' | 'R';

/** Ordered taps, each applied before the step its tick names. */
type Taps = readonly (readonly [tick: number, tap: FuryTap])[];

/** Ways to drive a run that DEV and e2e builds add to it. */
interface FuryDebug {
  /**
   * Plays on to `tick`, or to a death or the perk screen, in 1/60 s frames of
   * two steps, tapping before the step each tap's tick names and waiting for
   * loads between frames. From a run held at tick 0 the pixels follow from
   * the taps alone.
   */
  seekTick(tick: number, taps?: Taps): Promise<void>;
  /** Stops the run where it stands; the canvas keeps drawing it. */
  freeze(): void;
  /**
   * Puts a held or frozen run back on the audio clock and its frame loop, as
   * a start from the title does. That clock starts at zero, so the run waits
   * until it passes the time the run stands at.
   */
  release(): void;
  poseTrace(): Promise<PoseTrace>;
}

/**
 * What DEV and e2e builds put on window.__fury once the page's keys reach the
 * run: the run, plus ways to drive it.
 */
export type FuryHandle = FurySession & FuryDebug;

/** Taps before each step with the taps due at it, skipping past ones. */
function tapFeed(made: FurySession, taps: Taps) {
  const due = taps.filter(([tick]) => tick > made.state.step);
  let next = 0;
  return (s: FuryState) => {
    for (let tap = due[next]; tap && tap[0] <= s.step + 1; tap = due[next]) {
      made.tap(tap[1] === 'L' ? -1 : 1);
      next += 1;
    }
  };
}

/** Adds FuryDebug to a mounted run and starts it, or holds it at tick 0. */
function publish(made: FurySession, boot: FuryBoot) {
  let target = -1;
  const freeze = () => {
    if (target >= 0) return;
    target = made.state.step;
    made.drive(() => (target + 0.5) * STEP);
  };
  const going = (tick: number) =>
    made.state.step < tick && !['dead', 'pick'].includes(made.state.phase);
  const seekTick = async (tick: number, taps: Taps = []) => {
    freeze();
    const feed = tapFeed(made, taps);
    while (going(tick)) {
      target = Math.min(tick, made.state.step + 2);
      made.frame(1 / 60, feed);
      await made.assetsIdle();
    }
  };
  const release = () => {
    if (target < 0) return;
    target = -1;
    made.undrive();
  };
  const debug: FuryDebug = { seekTick, freeze, release, poseTrace };
  Object.assign(made, debug);
  if (boot.hold) freeze();
  else made.start();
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
    const boot = DEBUG ? readBoot() : {};
    const options = { seed: boot.seed ?? seed, tutorial, resume, feats };
    const made = new FurySession(sound, options);
    const cancel = watchPhases(made, {
      offer: setOffer,
      cleared: (state) => cleared.current(state),
      dead: (state) => dead.current(state),
    });
    void made.mount(node).then(() => {
      if (DEBUG) publish(made, boot);
      else made.start();
      setSession(made);
    });
    return () => {
      cancel();
      made.dispose();
    };
  }, [host, sound, seed, tutorial, resume]);

  return { session, offer, setOffer };
}

/** DEV and e2e: the run goes on window.__fury once its keys reach it. */
function share(run: FurySession) {
  if (DEBUG) Reflect.set(window, '__fury', run);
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
    share(session);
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
