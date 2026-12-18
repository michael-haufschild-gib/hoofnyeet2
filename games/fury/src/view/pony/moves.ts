import {
  advance,
  playClip,
  type Pose,
  type Rig,
  type RigEvent,
  sample,
  type Track,
} from '../../../../../packages/rig/src/index';
import { PONY_MOVES } from '../../rigs/pony-moves';
import { rampage } from '../../sim/combat/slay';
import { STEP } from '../../sim/tuning';
import type { FuryState, Phase } from '../../sim/types/types';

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
 * Which of the pony's moves play, on two tracks of its rig: a stance that
 * loops (games/fury/src/rigs/pony-moves.ts) and, over it, an act played
 * once: the stagger when hit, the victory rear on a level clear, a taunt
 * when the combo reaches a callout. View memory, moved on by the sim's
 * ticks (s.step), never by frame time; a new move starts on the frame of
 * the tick that called for it.
 */
export class PonyMoves {
  private readonly rig: Rig;
  private readonly tracks: Track[] = [];
  private readonly cues: RigEvent[] = [];
  private standing: PonyStance | null = null;
  private acting: PonyAct | null = null;
  private step = -1;
  private combo = 0;
  private phase: Phase | null = null;
  private hitAt: number | null = null;

  constructor(rig: Rig) {
    this.rig = rig;
  }

  /** The stance track 0 loops, or null before the first update. */
  get stance(): PonyStance | null {
    return this.standing;
  }

  /** The act track 1 plays over the stance, or null while none does. */
  get act(): PonyAct | null {
    return this.acting;
  }

  /** Moves the tracks on to `s`'s tick, then starts what `s` and a hit at `hitAt` (sim s) call for. */
  update(s: FuryState, hitAt: number | null): void {
    this.catchUp(s.step);
    this.endAct();
    this.stand(s);
    if (this.phase !== null) this.cue(s, hitAt);
    this.phase = s.phase;
    this.combo = s.tally.combo;
    this.hitAt = hitAt;
  }

  /** Writes the tracks' pose at the tick they stand at into `p`, from the setup pose up. */
  sample(p: Pose): void {
    sample(this.rig, this.tracks, 0, p);
  }

  private catchUp(step: number): void {
    const ticks =
      this.step < 0 ? 0 : Math.min(MOST_TICKS, Math.max(0, step - this.step));
    this.step = step;
    for (let tick = 0; tick < ticks; tick += 1)
      advance(this.rig, this.tracks, 1 / STEP, this.cues);
    this.cues.length = 0;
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

  private cue(s: FuryState, hitAt: number | null): void {
    if (hitAt !== null && hitAt !== this.hitAt) this.play('stagger');
    else if (s.phase === 'clear' && this.phase !== 'clear')
      this.play('victory');
    else if (this.acting === null && calledOut(this.combo, s.tally.combo))
      this.play('taunt');
  }

  private play(act: PonyAct): void {
    playClip(this.tracks, ACT_TRACK, act, { mixDuration: ACT_IN });
    this.acting = act;
  }

  /** Hands an act that has played to its end back to the stance. */
  private endAct(): void {
    const track = this.tracks[ACT_TRACK];
    if (this.acting === null || track === undefined) return;
    if (track.time < PONY_MOVES[this.acting].duration) return;
    playClip(this.tracks, ACT_TRACK, null, { mixDuration: ACT_OUT });
    this.acting = null;
  }
}
