import { random } from '../../../../packages/core/src/index';
import {
  DEMOLITION_GO,
  demolitionResult,
  exposedSide,
} from '../../src/sim/demolition';
import { applyFury, type FuryAction } from '../../src/sim/def';
import type { FuryOptions } from '../../src/sim/fresh';
import { specialReady } from '../../src/sim/combat/charge';
import { kickable } from '../../src/sim/combat/kick';
import type { PerkId } from '../../src/sim/types/perk-ids';
import { nextBribe } from '../../src/sim/gear/loot';
import { createFury, stepFury } from '../../src/sim/sim';
import { CONTACT, REACH, STEP, STRIKE, SWEET } from '../../src/sim/tuning';
import type {
  Enemy,
  FuryEvent,
  FuryState,
  Side,
} from '../../src/sim/types/types';

const SIDES = [-1, 1] as const;
const TAP = { [-1]: 'L', 1: 'R' } as const;

function ripe(s: FuryState, e: Enemy, side: Side) {
  if (e.kind === 'vip' || !kickable(s, e, side)) return false;
  if (e.path.type === 'arc') return (s.time - e.path.at) / e.path.span >= 0.92;
  return e.d <= SWEET - 6;
}

/**
 * Decides, right after a step, what the player does before the next one.
 * `act` applies an action at once, so a bot can look at what it did.
 */
export type FuryBot = (s: FuryState, act: (action: FuryAction) => void) => void;

// Bots act for the next tick. The target's stopwatch stays at zero until GO.
function demolitionBeat(s: FuryState, period: number) {
  const round = s.demolition;
  return (
    round &&
    s.step - s.levelStep + 1 >= DEMOLITION_GO &&
    round.ticks % period === 0 &&
    demolitionResult(round) === 'playing'
  );
}

/** Kicks everything as it reaches the sweet zone, takes the first perk offered. */
export const perfectBot: FuryBot = (s, act) => {
  const round = s.demolition;
  if (round) {
    if (demolitionBeat(s, 15)) act(TAP[exposedSide(round)]);
    return;
  }
  if (s.phase === 'pick') act({ pick: 0 });
  for (const side of SIDES)
    if (s.enemies.some((e) => ripe(s, e, side))) act(TAP[side]);
};

/** Spends every charged special on the first incoming threat, then plays normally. */
export const specialBot: FuryBot = (s, act) => {
  const incoming = (e: Enemy) => e.kind !== 'vip' && !e.crossed && e.d <= 270;
  if (specialReady(s) && s.enemies.some(incoming)) act('S');
  perfectBot(s, act);
};

// Test the physical downs and lifts at fixed offsets independent of the soundtrack.
const MERCENARY = [
  [18, 'L'],
  [36, 'R'],
  [56, 'R'],
  [59, { key: 'P', held: 'R' }],
  [78, 'P'],
  [95, 'L'],
  [97, { key: 'R', held: 'L' }],
  [117, 'L'],
  [134, 'P'],
  [137, { key: 'R', held: 'P' }],
  [151, 'sDown'],
  [153, { key: 'P', held: 'S' }],
  [157, 'sUp'],
  [174, 'sDown'],
  [176, 'sUp'],
] as const;

const BOOT = [
  [18, 'L'],
  [39, 'L'],
  [60, 'P'],
  [73, 'R'],
  [91, 'P'],
  [108, 'R'],
  [125, 'sDown'],
  [127, { key: 'P', held: 'S' }],
  [131, 'sUp'],
  [141, 'sDown'],
  [143, 'sUp'],
] as const;

/** Play the same phrase twice. A locked early entry and a late repeat must both leave the bank alone. */
export function footworkBot(move: 'mercenary' | 'boot'): FuryBot {
  const line = move === 'boot' ? BOOT : MERCENARY;
  let start: number | undefined;
  let next = 0;
  let repeated = false;
  return (s, act) => {
    if (s.meter.special?.footwork) return;
    if (next === line.length && !repeated) {
      repeated = true;
      next = 0;
      start = undefined;
    }
    const press = line[next];
    if (!press) return specialBot(s, act);
    if (start === undefined) {
      if (s.stop === 0 || s.phase !== 'wave' || !s.enemies.length)
        return perfectBot(s, act);
      start = s.step;
    }
    const [offset, key] = press;
    if (s.step - start < offset) return;
    act(key);
    next++;
  };
}

/** Mashes both thumbs together four times a second without watching the lane. */
export const doubleThumbBot: FuryBot = (s, act) => {
  if (s.phase === 'pick') act({ pick: 0 });
  if (s.demolition) {
    if (!demolitionBeat(s, 30)) return;
  } else {
    if (s.phase !== 'wave' && s.phase !== 'boss') return;
    if ((s.step - s.levelStep) % 30 !== 0) return;
  }
  act('L');
  act('R');
};

/** Plays perfectly, but rerolls twice when it can pay and takes the last perk. */
export const rerollBot: FuryBot = (s, act) => {
  if (s.phase === 'pick') {
    while (s.rerolls < 2) {
      const bribe = nextBribe(s);
      if (!bribe || s.tally.coins < bribe.cost) break;
      act('X');
    }
    act({ pick: s.offer.length - 1 });
  }
  perfectBot(s, act);
};

/** Plays perfectly until `tick`, then stands there and takes it. */
export function quitterBot(tick: number): FuryBot {
  return (s, act) => {
    if (s.step < tick) perfectBot(s, act);
  };
}

/** Plays perfectly and takes the first perk in `prefer` it lacks, else the first offered. */
export function collectorBot(prefer: readonly PerkId[]): FuryBot {
  return (s, act) => {
    if (s.phase === 'pick') {
      const want = s.offer.findIndex(
        (perk) => prefer.includes(perk) && !s.perks.includes(perk),
      );
      act({ pick: Math.max(0, want) });
    }
    perfectBot(s, act);
  };
}

/** Plays perfectly and also taps a random side about `rate` times a second, which mostly whiffs. */
export function whiffBot(seed: number, rate = 1.5): FuryBot {
  const roll = random(seed);
  return (s, act) => {
    perfectBot(s, act);
    if (roll() < rate * STEP) act(roll() < 0.5 ? 'L' : 'R');
  };
}

/**
 * Kicks late: most attackers between the contact and strike points, some early
 * enough to grade good, one in ten not at all, and three VIPs in ten. Picks a
 * random perk.
 */
export function sloppyBot(seed: number): FuryBot {
  const roll = random(seed);
  const plans = new Map<string, number>();
  const planFor = (e: Enemy) => {
    const key = [e.uid, e.side, e.flips, e.hp].join(':');
    const known = plans.get(key);
    if (known !== undefined) return known;
    const r = roll();
    const late = CONTACT + 4 + (STRIKE - CONTACT - 4) * roll();
    const early = SWEET + (REACH - SWEET) * 0.8 * roll();
    let d = r < 0.1 ? -1 : r < 0.3 ? early : late;
    if (e.kind === 'vip') d = r < 0.3 ? late : -1;
    plans.set(key, d);
    return d;
  };
  const due = (s: FuryState, e: Enemy, side: Side) => {
    if (!kickable(s, e, side)) return false;
    const d = planFor(e);
    if (d < 0) return false;
    if (e.path.type === 'arc')
      return (s.time - e.path.at) / e.path.span >= 0.95;
    return e.d <= d;
  };
  return (s, act) => {
    if (s.phase === 'pick') act({ pick: Math.floor(roll() * s.offer.length) });
    for (const side of SIDES)
      if (s.enemies.some((e) => due(s, e, side))) act(TAP[side]);
  };
}

/** One sim step, returning the events it raised. */
export function stepOnce(s: FuryState) {
  stepFury(s);
  const events = [...s.events];
  s.events.length = 0;
  return events;
}

/**
 * Plays a run with perfectBot. Stops when `done` says so, on death, or once
 * the run is `limit` sim seconds old.
 */
export function playFury(
  s: FuryState,
  done: (s: FuryState) => boolean,
  limit = 400,
) {
  const events: FuryEvent[] = [];
  const act = (action: FuryAction) => applyFury(s, action);
  while (!done(s) && s.phase !== 'dead' && s.time < limit) {
    events.push(...stepOnce(s));
    perfectBot(s, act);
  }
  return events;
}

/** Stands there and takes it until the pony is dead. */
export function standStill(s: FuryState, limit = 120) {
  const events: FuryEvent[] = [];
  while (s.phase !== 'dead' && s.time < limit) events.push(...stepOnce(s));
  return events;
}

/** A bot's run as InputLog inputs, and the state it ended in. */
export interface Recording {
  inputs: [tick: number, action: FuryAction][];
  end: number;
  state: FuryState;
}

/**
 * Plays `bot` from createFury(options) until `done` or death. Each action is
 * logged at the tick of the step that will apply it (the step after the one
 * the bot saw). Throws past `maxTicks`, which means the bot is stuck.
 */
export function recordFury(
  options: FuryOptions,
  bot: FuryBot,
  done: (s: FuryState) => boolean,
  maxTicks = 120 * 60 * 15,
): Recording {
  const s = createFury(options);
  const inputs: Recording['inputs'] = [];
  const act = (action: FuryAction) => {
    inputs.push([s.step + 1, action]);
    applyFury(s, action);
  };
  const over = () => done(s) || s.phase === 'dead';
  while (!over()) {
    if (s.step >= maxTicks) throw new Error(`bot still playing at ${maxTicks}`);
    stepFury(s);
    s.events.length = 0;
    if (!over()) bot(s, act);
  }
  return { inputs, end: s.step, state: s };
}
