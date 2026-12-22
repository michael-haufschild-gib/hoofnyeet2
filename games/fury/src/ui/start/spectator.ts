import { InputChords } from '../../../../../packages/platform/src/index';
import { FURY_CHORDS } from '../../input';
import { tinGuard, type KickPreview } from '../../sim/combat/carry';
import { oppositionLeft, specialReady } from '../../sim/combat/charge';
import { kickable, weighKick } from '../../sim/combat/kick';
import { commandResting } from '../../sim/combat/perform';
import { arcReached } from '../../sim/combat/paths';
import { bystander } from '../../sim/combat/slay';
import { GUARD_TICKS, specialRunning } from '../../sim/combat/special';
import { autoInSight, nuclearOpening } from '../../sim/combat/supers';
import type { FuryAction } from '../../sim/def';
import {
  demolitionResult,
  exposedSide,
  workshopTick,
} from '../../sim/demolition';
import {
  FOOTWORK,
  powerHolds,
  type FootFigure,
  type FootPad,
} from '../../sim/footwork';
import { BACK_ROW } from '../../sim/gear/crew';
import { beforeDeadline, STEP, STRIKE, SWEET } from '../../sim/tuning';
import {
  encoreGap,
  powerAvailable,
  powerCount,
} from '../../sim/types/footwork';
import type { PerkId } from '../../sim/types/perk-ids';
import type { Enemy, FuryState, Side } from '../../sim/types/types';

type State = Readonly<FuryState>;
type Choice = FootPad | { pick: number } | null;
type Actions = Pick<FuryAction[], 'push'>;
type Cue = FootFigure['notes'][number]['key'];
type SideKey = 'L' | 'R';
type Ready = Record<FootPad, number>;

// The same two thumbs as the mobile trial. Only opposite hands can make a quick double.
const REPEAT = Math.ceil(0.166 / STEP);
const REACH = Math.ceil(0.24 / STEP);
const ALTERNATE = 8;
const PAIR_GAP = 2;
const HOLD = 7;
const OTHER = { L: 'P', P: 'L', R: 'S', S: 'R' } as const;
const READ_TRAY = Math.round(0.75 / STEP);
const PREFERRED: readonly PerkId[] = [
  'beater',
  'lucky',
  'heavy',
  'auditor',
  'udder',
  'pepper',
  'carbon',
  'pinball',
  'rubber',
  'teapot',
  'disco',
  'trifle',
  'spring',
  'discount',
];

/** The tray index shown and bought by the computer, or -1 when the shop is empty. */
export function spectatorChoice(offer: readonly PerkId[]): number {
  for (const id of PREFERRED) {
    const index = offer.indexOf(id);
    if (index >= 0) return index;
  }
  return offer.length ? 0 : -1;
}

function pick(s: State): Choice {
  if (Math.round((s.time - s.since) / STEP) < READ_TRAY) return null;
  const index = spectatorChoice(s.offer);
  return index < 0 ? null : { pick: index };
}

function leg(side: Side): SideKey {
  return side === -1 ? 'L' : 'R';
}

function scrap(s: State) {
  const round = s.demolition;
  if (!round || demolitionResult(round) !== 'playing') return null;
  if (!workshopTick(s.step + 1 - s.levelStep) || round.ticks % 22) return null;
  return leg(exposedSide(round));
}

function lane(s: State, side: Side, preview: KickPreview) {
  if (beforeDeadline(preview.at, s.pony.locks[side])) return;
  let first: Enemy | undefined;
  for (const e of s.enemies) {
    if (e.kind === 'vip' && kickable(s, e, side, preview)) return;
    first = weighKick(s, side, e, first, preview);
  }
  return first && readyToStrike(s, first, preview) ? first : undefined;
}

function readyToStrike(s: State, target: Enemy, preview: KickPreview) {
  if (target.path.type === 'arc')
    return arcReached(target.path, preview.at, 0.9);
  const sweet = STRIKE + (SWEET - STRIKE) * s.mods.sweet;
  return preview.targetD <= sweet || tinGuard(s, target, preview) === 'braced';
}

function counter(s: State, preview: KickPreview, free: Ready): SideKey | null {
  preview.at = (s.step + 1) * STEP;
  preview.special = specialRunning(s.meter.special, s.step + 1);
  const left = s.step >= free.L && lane(s, -1, preview);
  const right = s.step >= free.R && lane(s, 1, preview);
  if (!left) return right ? 'R' : null;
  if (!right) return 'L';
  if (left.kind === 'pinata') return 'R';
  if (right.kind === 'pinata') return 'L';
  return leg(left.at <= right.at ? -1 : 1);
}

function visibleTarget(e: Enemy, armed: boolean) {
  if (e.crossed || bystander(e) || e.d > BACK_ROW) return false;
  if (e.kind === 'boss' && e.path.type === 'arc') return false;
  return armed || e.path.type !== 'hold';
}

function leading(s: State) {
  let front: Enemy | undefined;
  for (const e of s.enemies) {
    if (!visibleTarget(e, s.meter.armed)) continue;
    if (!front || e.d < front.d) front = e;
  }
  return front;
}

// Leave the longer numbers for a gap bought by the previous move.
function startsWith(page: FootFigure, kick: SideKey) {
  return page.beginner && page.notes[0]?.key === kick;
}

function select(s: State, learned: number, opener: SideKey | null) {
  const { recent } = s.tally;
  let best: FootFigure | undefined;
  let value = -1;
  for (let i = learned - 1; i >= 0; i--) {
    const page = FOOTWORK[i];
    if (!page || commandResting(s, page)) continue;
    if (opener && !startsWith(page, opener)) continue;
    const score = encoreGap(recent, page.code, recent?.length ?? 0);
    if (score <= value) continue;
    best = page;
    value = score;
  }
  return best;
}

// Emit the first down separately, then the matching chord edge two ticks later.
// P leads SP to keep both presses distinct from the solo S finishing the page.
const PAIRS = {
  LR: ['L', 'R'],
  RP: ['R', 'P'],
  SP: ['P', 'S'],
} as const;

function waitingForContact(s: State) {
  const move = s.meter.special;
  if (!move) return false;
  if (move.footwork) return !move.performed;
  return move.id !== 'dung' && s.tally.lastSpecial?.atHit !== move.atHit;
}

function auto(s: State, front: Enemy) {
  if (!autoInSight(s, front.side)) return null;
  if (beforeDeadline((s.step + 1) * STEP, s.pony.locks[front.side]))
    return null;
  if (s.meter.weapon === 'nuke' && nuclearOpening(s) === 'aim') return null;
  return leg(front.side);
}

function reserved(s: State) {
  return (
    s.meter.solo || s.meter.detonationTick !== undefined || waitingForContact(s)
  );
}

// A Rampage tramples the crowd, but a headliner can bite straight through it.
function safeThrough(s: State) {
  const rage = s.phase === 'wave' ? s.meter.until : 0;
  const free = Math.round(Math.max(rage, s.pony.invuln) / STEP);
  return Math.max(
    free,
    s.meter.guard?.untilTick ?? 0,
    s.meter.protectedUntil ?? 0,
  );
}

// A double kick commits both beats to one lane. Answer the other side first.
function otherLaneDue(s: State, kick: SideKey) {
  for (const e of s.enemies) {
    if (e.at > s.time + 0.33 || !visibleTarget(e, false)) continue;
    if (leg(e.side) !== kick) return true;
  }
  return false;
}

// Open on a real counter. A long follow-up has to fit inside the cover
// already earned, even if each remaining press changes pads.
function fitsExchange(
  s: State,
  page: FootFigure,
  kick: SideKey | null,
  cover: number,
) {
  if (s.phase !== 'boss') return true;
  if (page.notes[0]?.key !== kick) return false;
  if (cover < GUARD_TICKS) return page.beginner;
  return cover >= (page.notes.length - 1) * REACH;
}

function crossing(e: Enemy) {
  return e.kind === 'vip' && !e.crossed;
}

class Spectator {
  private enabled = false;
  private readonly controls = new InputChords({
    ...FURY_CHORDS,
    active: () => this.enabled,
  });
  private readonly lifts = [-1, -1];
  private readonly preview: KickPreview = {
    d: 0,
    x: 0,
    y: 0,
    side: 1,
    at: 0,
    rank: 0,
    targetD: 0,
    special: false,
  };
  private readonly free: Ready = { L: 0, P: 0, R: 0, S: 0 };
  private page: FootFigure | undefined;
  private slot = 0;
  private partner: FootPad | undefined;
  private visit = -1;
  private learned = 0;
  private next = 0;
  private lastAct = -1;

  private ready(s: State, covered: boolean) {
    if (this.learned <= (s.meter.resting?.length ?? 0)) return false;
    if ((s.meter.protectedUntil ?? 0) - s.step > 2 * GUARD_TICKS) return false;
    return this.lastAct !== s.since || covered;
  }

  // Doubling the same kick after clearing a lane costs empty swings outside Rampage.
  private repeats(s: State, page: FootFigure) {
    return (
      this.lastAct === s.since &&
      s.meter.until <= s.time &&
      page.notes[0]?.key === page.notes[1]?.key
    );
  }

  private perform(s: State, kick: SideKey | null): Cue | null {
    const cover = safeThrough(s) - s.step;
    const covered = cover >= GUARD_TICKS;
    if (!this.ready(s, covered)) return kick;
    if (!covered && (!kick || otherLaneDue(s, kick))) return kick;
    if (s.enemies.some(crossing) || !oppositionLeft(s)) return kick;
    const page = select(s, this.learned, covered ? null : kick);
    if (!page || this.repeats(s, page) || !fitsExchange(s, page, kick, cover))
      return kick;
    this.page = page;
    this.slot = 0;
    this.lastAct = s.since;
    return page.notes[0]?.key ?? null;
  }

  private play(s: State): Cue | null {
    const note = this.page?.notes[this.slot];
    if (note) return note.key;
    if (reserved(s)) return null;
    const front = leading(s);
    if (s.meter.armed && front) return auto(s, front);
    const kick = counter(s, this.preview, this.free);
    if (!front || s.meter.special || s.meter.armed) return kick;
    if (
      front.d < STRIKE * 2 &&
      s.step >= this.free.S &&
      specialReady(s) &&
      !powerHolds(s.footwork, s.step + 1)
    ) {
      return 'S';
    }
    return this.perform(s, kick);
  }

  private down(key: FootPad, tick: number, gap = ALTERNATE) {
    this.next = tick + gap;
    this.free[key] = tick + REPEAT;
    this.free[OTHER[key]] = tick + REACH;
    return key;
  }

  private combat(s: State): Choice {
    const { step } = s;
    if (step < this.next) return null;
    if (this.partner) {
      const partner = this.partner;
      this.partner = undefined;
      return this.down(partner, step);
    }
    const key = this.play(s);
    if (!key) return null;
    if (key === 'LR' || key === 'RP' || key === 'SP') {
      const [first, second] = PAIRS[key];
      if (step < this.free[first] || step + PAIR_GAP < this.free[second])
        return null;
      this.partner = second;
      this.slot++;
      return this.down(first, step, PAIR_GAP);
    }
    if (step < this.free[key]) return null;
    this.slot++;
    return this.down(key, step);
  }

  private choose(s: State): Choice {
    if (s.stop !== this.visit) {
      this.visit = s.stop;
      this.learned = powerCount(s.seed, s.stop);
    }
    if (s.phase === 'wave' || s.phase === 'boss') return this.combat(s);
    this.page = undefined;
    this.partner = undefined;
    if (s.phase === 'pick') return pick(s);
    if (s.phase === 'demolition') return scrap(s);
    return null;
  }

  private lift(tick: number, out: Actions) {
    for (let thumb = 0; thumb < this.lifts.length; thumb++) {
      if (this.lifts[thumb] !== tick) continue;
      const up = this.controls.release(thumb);
      if (up !== undefined) out.push(up);
    }
  }

  sample(s: State, out: Actions) {
    this.enabled = powerAvailable(s.stop) && s.phase !== 'demolition';
    this.lift(s.step, out);
    const next = this.choose(s);
    if (!next) return;
    if (typeof next === 'object') {
      out.push(next);
      return;
    }
    const thumb = next === 'L' || next === 'P' ? 0 : 1;
    const ms = s.time * 1000;
    const stale = this.controls.interruption(ms);
    if (stale !== undefined) out.push(stale);
    out.push(this.controls.press(thumb, next === 'S' ? 'sDown' : next, ms));
    this.lifts[thumb] = s.step + HOLD;
  }
}

/** One spectator controller per run. Append this tick's ordinary input in device order. */
export function createFurySpectator() {
  const player = new Spectator();
  return (s: State, out: Actions): void => player.sample(s, out);
}
