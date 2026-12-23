import {
  advance,
  type Affine,
  compileRig,
  createPose,
  playClip,
  type Pose,
  type Rig,
  type RigEvent,
  sample,
  solveWorld,
  type Track,
} from '../../../../../packages/rig/src/index';
import { PONY, PONY_FRAMES } from '../../rigs/pony';
import { PONY_MOVES } from '../../rigs/pony-moves';
import { rampage } from '../../sim/combat/slay';
import { KNOCKOUT_CUES } from '../../content/finish';
import { STEP } from '../../sim/tuning';
import type { FuryState, Side } from '../../sim/types/types';
import { PonyAttacks } from './attacks';

let compiled: Rig | null = null;

/** The pony rig, compiled once and shared by every PonyView. */
export function ponyRig(): Rig {
  if (compiled !== null) return compiled;
  const made = compileRig(PONY, PONY_FRAMES);
  if (!made.ok)
    throw new Error(
      `[AGENT FIX]: games/fury/src/rigs/pony.ts does not compile: ${JSON.stringify(made.error)}`,
    );
  compiled = made.value;
  return compiled;
}

/** The loop the pony stands in, by what the run is doing. */
type PonyStance = 'breathe' | 'gallop' | 'rampage' | 'dizzy' | 'exhausted';
/** A move played once over the stance, and faded out when it ends. */
type PonyAct = 'stagger' | 'victory' | 'taunt';

/** Track 0 loops the stance; track 1 plays an act over it. */
const STANCE_TRACK = 0;
const ACT_TRACK = 1;
/** Seconds one stance crossfades into the next. */
const STANCE_FADE = 0.2;
/** Seconds an act takes to come in, and to hand back to the stance once over. */
const ACT_IN = 0.08;
const ACT_OUT = 0.25;
/** Whiffs in a row that leave the pony dizzy: the longest run the crowd names (games/fury/src/sim/combat/kick.ts FLAIL). */
const DIZZY_WHIFFS = 3;
/** Seconds the pony stays dizzy after the last of those whiffs. */
const DIZZY_TIME = 2.5;
/**
 * The combos the crowd calls out, which the sim raises a 'combo' event for
 * (games/fury/src/sim/combat/slay.ts#growCombo): reaching one earns a
 * taunt. games/fury/tests/browser/pony-triggers.spec.ts holds the two to the
 * same ticks.
 */
const TAUNT_COMBOS = [10, 25, 50, 75, 100, 150, 200, 300, 400, 500];
/** The gallop's speed leaving a world, and what it gains by full stride. */
const GALLOP_START = 1;
const GALLOP_GAIN = 0.8;
/**
 * Seconds the gallop takes to reach full stride. The pony gallops in the
 * air under its jetpack, so its stride keeps its own pace, not the track's.
 */
const GALLOP_RAMP = 1.7;
/** Most sim ticks one update catches up, so a long gap costs no long loop. */
const MOST_TICKS = 240;
/**
 * Which act gives way to which: a hit staggers the pony through anything, a
 * clear's victory cuts a taunt short, and an act called while a stronger
 * one plays waits for it.
 */
const ACT_RANK: Readonly<Record<PonyAct, number>> = {
  taunt: 0,
  victory: 1,
  stagger: 2,
};

function dizzy(s: FuryState) {
  const last = s.pony.lastKick;
  if (s.pony.whiffs < DIZZY_WHIFFS || last.grade !== 'whiff') return false;
  return s.time - last.at < DIZZY_TIME;
}

function exhausted(s: FuryState) {
  return s.pony.maxHearts > 1 && s.pony.hearts <= 1;
}

/**
 * The stance `s` calls for: galloping between worlds, the bull's stance
 * while a rampage lasts, dizzy after a run of whiffs, exhausted on the last
 * heart, and breathing otherwise.
 */
function stanceOf(s: FuryState): PonyStance {
  if (s.phase === 'travel') return 'gallop';
  if (rampage(s)) return 'rampage';
  if (dizzy(s)) return 'dizzy';
  if (exhausted(s)) return 'exhausted';
  return 'breathe';
}

/** The gallop quickens over the trip's first GALLOP_RAMP seconds. */
function gallopSpeed(s: FuryState) {
  const flown = Math.max(0, s.time - s.since);
  return GALLOP_START + Math.min(1, flown / GALLOP_RAMP) * GALLOP_GAIN;
}

/** True when the combo went past one the crowd calls out since it was `before`. */
function calledOut(before: number, now: number) {
  return TAUNT_COMBOS.some((combo) => before < combo && now >= combo);
}

/**
 * Sim ticks per step of the gore's physics world
 * (games/fury/src/view/pony/ragdoll.ts#GoreWorld), which steps on every
 * second tick; PoseTrail keeps the pony's moves at those steps.
 */
export const STEP_TICKS = 2;

/**
 * The pony's stance and act at its last two physics steps (the sim ticks
 * that are a multiple of STEP_TICKS), sampled from ticks with aheadS 0 as
 * PonyMoves moves its tracks on: what its ragdoll launches from
 * (games/fury/src/view/pony/ragdoll.ts), so the launch is the same at any
 * display rate.
 */
export class PoseTrail {
  /** The tracks' pose at the latest physics step, and at the one before. */
  private now: Pose;
  private prev: Pose;
  /** Physics steps kept, up to two. */
  private kept = 0;

  constructor(rig: Rig) {
    this.now = createPose(rig);
    this.prev = createPose(rig);
  }

  /** Keeps what `tracks` give `rig` now, at a physics step, as the latest; the latest before it becomes the one before. */
  keep(rig: Rig, tracks: readonly Track[]): void {
    const older = this.prev;
    this.prev = this.now;
    this.now = older;
    sample(rig, tracks, 0, this.now);
    this.kept = Math.min(2, this.kept + 1);
  }

  /**
   * Solves `drawn` (the pose the pony was last drawn in) into `now`, and
   * into `prev` that pose less what the tracks moved over the last physics
   * step, both placed at `root`, with prev set back by `knock` px/s so a
   * launch from the two carries it; returns the seconds between them, one
   * physics step.
   */
  launch(
    rig: Rig,
    drawn: Pose,
    root: Affine,
    now: Pose,
    prev: Pose,
    knock: readonly [number, number],
  ): number {
    const dtS = STEP_TICKS * STEP;
    const moving = this.kept === 2;
    now.local.set(drawn.local);
    for (let i = 0; i < prev.local.length; i += 1) {
      const moved = (this.now.local[i] ?? 0) - (this.prev.local[i] ?? 0);
      prev.local[i] = (drawn.local[i] ?? 0) - (moving ? moved : 0);
    }
    solveWorld(rig, now, root);
    const tx = root.tx - knock[0] * dtS;
    solveWorld(rig, prev, { ...root, tx, ty: root.ty - knock[1] * dtS });
    return dtS;
  }
}

/** The trail of each pose PonyMoves samples into, by that pose. */
const TRAILS = new WeakMap<Pose, PoseTrail>();

/**
 * The trail of the PonyMoves that samples into pose `p` (PonyView.pose);
 * null for a pose PonyMoves has never sampled into.
 */
export function poseTrail(p: Pose): PoseTrail | null {
  return TRAILS.get(p) ?? null;
}

/**
 * Which of the pony's moves play, on two tracks of its rig: a stance that
 * loops (games/fury/src/rigs/pony-moves.ts) and, over it, an act played
 * once: the stagger when hit, the victory rear on a level clear, a taunt
 * when the combo reaches a callout. An act called while a stronger one
 * plays (ACT_RANK) waits and plays after it; a victory still waiting once
 * the clear is over is dropped. View memory, moved on by the sim's ticks
 * (s.step), never by frame time; a new move starts on the frame of the
 * tick that called for it.
 */
export class PonyMoves {
  /** The buck can catch both taps even if they arrived between two draws. */
  readonly attacks: PonyAttacks;
  private readonly rig: Rig;
  private readonly tracks: Track[] = [];
  private readonly cues: RigEvent[] = [];
  private readonly trail: PoseTrail;
  private standing: PonyStance | null = null;
  private acting: PonyAct | null = null;
  /** Acts called while a stronger one played, in the order they play. */
  private readonly waiting: PonyAct[] = [];
  private step = -1;
  private combo = 0;
  private reared: boolean | null = null;
  private hitAt: number | null = null;
  private hitSide: Side = -1;

  constructor(rig: Rig) {
    this.rig = rig;
    this.trail = new PoseTrail(rig);
    playClip(this.tracks, ACT_TRACK, null);
    this.attacks = new PonyAttacks(rig, this.tracks);
  }

  /** The stance track 0 loops, or null before the first update. */
  get stance(): PonyStance | null {
    return this.standing;
  }

  /** The act track 1 plays over the stance, or null while none does. */
  get act(): PonyAct | null {
    return this.acting;
  }

  /** The rig events the last update's ticks raised, in order: the footfalls, snorts and the rest of PonyCue. */
  get events(): readonly RigEvent[] {
    return this.cues;
  }

  /** Moves the tracks on to `s`'s tick, then starts what `s` and a hit at `hitAt` (sim s) call for. */
  update(s: FuryState, hitAt: number | null, hitSide: Side = -1): void {
    this.hitSide = hitSide;
    this.catchUp(s.step);
    this.endAct(s);
    this.stand(s);
    const rear =
      s.phase === 'clear' &&
      s.time - s.since + STEP * 0.5 >= KNOCKOUT_CUES.breakup;
    if (this.reared !== null) this.cue(s, hitAt, rear);
    this.reared = rear;
    this.combo = s.tally.combo;
    this.hitAt = hitAt;
    this.attacks.update(s);
  }

  /**
   * Writes the tracks' pose at the tick they stand at into `p`, from the
   * setup pose up; poseTrail(p) then finds this PonyMoves' trail.
   */
  sample(p: Pose): void {
    if (!TRAILS.has(p)) TRAILS.set(p, this.trail);
    // A turn puts the other end of the pony under the same blow. Only the
    // drawing changes sides, so the trail never sees a 32 px velocity spike.
    const act = this.tracks[ACT_TRACK];
    if (this.acting !== 'stagger' || !act) return this.attacks.sample(p);
    const original = act.clip;
    act.clip = this.hitSide === 1 ? 'headOn' : 'stagger';
    this.attacks.sample(p);
    act.clip = original;
  }

  /** Advances the tracks tick by tick to `step`, keeping the last two physics steps among those ticks on the trail. */
  private catchUp(step: number): void {
    this.cues.length = 0;
    const ticks =
      this.step < 0 ? 0 : Math.min(MOST_TICKS, Math.max(0, step - this.step));
    this.step = step;
    for (let tick = step - ticks + 1; tick <= step; tick += 1) {
      advance(this.rig, this.tracks, 1 / STEP, this.cues);
      const last = step - tick < 2 * STEP_TICKS;
      if (last && tick % STEP_TICKS === 0)
        this.trail.keep(this.rig, this.tracks);
    }
  }

  private stand(s: FuryState): void {
    const next = stanceOf(s);
    if (next !== this.standing) {
      const mixDuration = this.standing === null ? 0 : STANCE_FADE;
      playClip(this.tracks, STANCE_TRACK, next, { loop: true, mixDuration });
      this.standing = next;
    }
    const track = this.tracks[STANCE_TRACK];
    if (track !== undefined && next === 'gallop') track.speed = gallopSpeed(s);
  }

  private cue(s: FuryState, hitAt: number | null, rear: boolean): void {
    if (hitAt !== null && hitAt !== this.hitAt) this.call('stagger');
    // Keep the winning kick on the boss until it comes apart.
    if (rear && !this.reared) this.call('victory');
    if (calledOut(this.combo, s.tally.combo)) this.call('taunt');
  }

  /**
   * Plays `act` now when nothing plays or it outranks what does (a hit
   * restarts the stagger), putting a cut-short victory or taunt back to
   * play after it; else it waits its turn.
   */
  private call(act: PonyAct): void {
    const now = this.acting;
    if (now !== null && act !== 'stagger' && ACT_RANK[act] <= ACT_RANK[now]) {
      if (!this.waiting.includes(act)) this.waiting.push(act);
      return;
    }
    if (now !== null && now !== act) this.waiting.unshift(now);
    this.play(act);
  }

  private play(act: PonyAct): void {
    const clip = act === 'stagger' && this.hitSide === 1 ? 'headOn' : act;
    playClip(this.tracks, ACT_TRACK, clip, { mixDuration: ACT_IN });
    this.acting = act;
  }

  /** Hands an act that has played to its end to the next act waiting, or back to the stance. */
  private endAct(s: FuryState): void {
    const track = this.tracks[ACT_TRACK];
    if (this.acting === null || track === undefined) return;
    if (track.time < PONY_MOVES[this.acting].duration) return;
    this.acting = null;
    let next = this.waiting.shift();
    while (next === 'victory' && s.phase !== 'clear')
      next = this.waiting.shift();
    if (next !== undefined) this.play(next);
    else playClip(this.tracks, ACT_TRACK, null, { mixDuration: ACT_OUT });
  }
}
