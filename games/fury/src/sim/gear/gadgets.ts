import { explode, PERCH, wound } from '../combat/blast';
import { oppositionLeft } from '../combat/charge';
import { draws } from '../draws';
import { nextBeat, retreat } from '../combat/paths';
import {
  GADGET_LEVELS,
  GADGETS,
  type GadgetId,
  type PerkId,
} from '../types/perk-ids';
import { slay } from '../combat/slay';
import { BACK_ROW, directedLane, machinePrey, outOfReach } from './crew';
import { OPEN_DOOR, runFreezer } from './freezer';
import { beforeDeadline, BLAST, depthOrder, DRIVE_SPAN } from '../tuning';
import type { Enemy, FuryState, Gadget, Missile, Side } from '../types/types';

/** Beats between firings at each level. */
const PERIOD: Record<GadgetId, readonly [number, number, number]> = {
  beans: [36, 32, 28],
  sheepish: [40, 36, 32],
  cod: [36, 32, 28],
  coil: [38, 34, 30],
  honk: [24, 18, 12],
  fridge: [44, 40, 36],
  frog: [40, 36, 32],
};

/** Seconds something dropped from the sky takes to land. */
export const DROP_TIME = 0.5;

/** The door blows out on impact. Each frog takes the same trip, one spring behind the last. */
export function frogFlight(index: number) {
  return 0.3 + index * 0.08;
}

/** Beats a machine rests between firings at its level. */
export function gadgetPeriod(gadget: Pick<Gadget, 'id' | 'level'>) {
  return PERIOD[gadget.id][Math.min(2, gadget.level - 1)] ?? 8;
}

/** The machines a set of perks adds up to. */
export function gadgetsFor(perks: readonly PerkId[]): Gadget[] {
  const out: Gadget[] = [];
  for (const id of GADGETS) {
    const level = perks.filter((perk) => perk === id).length;
    // Staggered, so a level does not open with every machine firing at once.
    if (level > 0)
      out.push({
        id,
        level: Math.min(GADGET_LEVELS, level),
        next: id === 'honk' ? 2 : 5 + out.length * 0.3,
      });
  }
  return out;
}

/** Adds a machine to the run, or upgrades the one it already carries. */
export function installGadget(s: FuryState, id: GadgetId) {
  const held = s.gadgets.find((gadget) => gadget.id === id);
  if (held) held.level = Math.min(GADGET_LEVELS, held.level + 1);
  else
    s.gadgets.push({ id, level: 1, next: id === 'honk' ? s.time : s.time + 5 });
}

/** Prey between two distances, nearest first. */
function inRange(s: FuryState, near: number, far: number, side?: Side) {
  return s.enemies
    .filter(
      (e) =>
        machinePrey(e) &&
        e.d >= near &&
        e.d <= far &&
        (side === undefined || e.side === side),
    )
    .sort((a, b) => depthOrder(a.d, b.d));
}

/** The side with more prey in a band, or 0 when the band is empty. */
function busier(s: FuryState, near: number, far: number): Side | 0 {
  const all = inRange(s, near, far);
  const first = all[0];
  if (!first) return 0;
  const lane = directedLane(s);
  let left = 0;
  for (const e of all) {
    if (e.side === lane) return lane;
    if (e.side === -1) left++;
  }
  if (left * 2 === all.length) return first.side;
  return left * 2 > all.length ? -1 : 1;
}

function announce(s: FuryState, g: Gadget, side: Side, x: number, delay = 0) {
  s.events.push({ type: 'gadget', id: g.id, side, x, delay });
}

function aim(s: FuryState, g: Gadget, target: Enemy) {
  const { side, x, uid } = target;
  s.events.push({ type: 'gadget', id: g.id, side, x, target: uid, delay: 0 });
}

function fireProjectile(s: FuryState, g: Gadget) {
  const side = busier(s, outOfReach(s), BACK_ROW);
  if (side === 0) return false;
  const gas = g.id === 'beans';
  s.uid += 1;
  const shot: Missile = {
    uid: s.uid,
    kind: gas ? 'gas' : 'drive',
    side,
    d: gas ? 56 : 60,
    end: gas ? 420 + g.level * 90 : 205 + DRIVE_SPAN * 1.5 * s.mods.driveSpan,
    pierce: gas ? g.level : 1 + g.level,
    chain: 0,
    big: false,
    bounced: gas,
    actor: 'sheep',
  };
  if (!gas) shot.cause = 'gadget';
  s.missiles.push(shot);
  announce(s, g, side, side * (gas ? 40 : 50));
  return true;
}

function punch(s: FuryState, g: Gadget) {
  const choices = inRange(s, outOfReach(s), 280 + g.level * 40);
  const lane = directedLane(s);
  const target = choices.find((e) => e.side === lane) ?? choices[0];
  if (!target) return false;
  aim(s, g, target);
  wound(s, target, g.level >= GADGET_LEVELS ? 2 : 1, 'gadget', 'good');
  return true;
}

function zap(s: FuryState, g: Gadget) {
  const queue = inRange(s, outOfReach(s), BACK_ROW);
  const lane = directedLane(s);
  if (lane)
    queue.sort((a, b) => Number(a.side === lane) - Number(b.side === lane));
  const targets = queue.slice(-Math.ceil(g.level / 2));
  for (const target of targets) {
    aim(s, g, target);
    wound(s, target, 1, 'gadget', 'good');
  }
  return targets.length > 0;
}

/** Where a walker will be when something dropped now lands on it. */
function lead(e: Enemy, floor: number, delay: number) {
  return Math.min(BACK_ROW - 24, Math.max(floor, e.d - e.v * delay));
}

function reload(s: FuryState, g: Gadget, beats: number) {
  g.next = nextBeat(s.grid, s.time + (beats - 0.5) * s.grid.beat);
}

function packFrogs(s: FuryState, side: Side, frog: Gadget) {
  const targets = inRange(s, 300, 700, side);
  if (!targets.length) return;
  const frogs: number[] = [];
  for (let i = 0; i < frog.level; i++) {
    const target = targets[i % targets.length];
    if (!target) continue;
    const delay = DROP_TIME + frogFlight(i);
    const d = lead(target, outOfReach(s) + 20, delay);
    frogs.push(d);
    s.strikes.push({
      at: s.time + delay,
      side,
      d,
      r: 64,
      echo: false,
      cause: 'gadget',
    });
  }
  reload(s, frog, gadgetPeriod(frog));
  return frogs;
}

function dropFridge(s: FuryState, g: Gadget) {
  if (s.freezer) return false;
  const side = busier(s, 260, 680);
  if (side === 0) return false;
  const queue = inRange(s, 260, 680, side);
  const middle = queue[Math.floor(queue.length / 2)];
  if (!middle) return false;
  const d = lead(middle, outOfReach(s) + 46, DROP_TIME);
  const r = BLAST * (0.9 + g.level * 0.15);
  const land = s.time + DROP_TIME;
  s.strikes.push({ at: land, side, d, r, echo: false, cause: 'gadget' });
  s.freezer = {
    side,
    d,
    land,
    next: land + OPEN_DOOR,
    until: land + 1.6 + g.level * 0.4,
    ammo: g.level === GADGET_LEVELS ? 2 : 1,
  };
  const frog = s.gadgets.find(
    (a) => a.id === 'frog' && !beforeDeadline(s.time, a.next),
  );
  const frogs = frog && packFrogs(s, side === 1 ? -1 : 1, frog);
  if (frogs)
    s.events.push({
      type: 'gadget',
      id: 'fridge',
      x: side * d,
      side,
      delay: DROP_TIME,
      frogs,
    });
  else announce(s, g, side, side * d, DROP_TIME);
  return true;
}

function rainFrogs(s: FuryState, g: Gadget) {
  const queue = inRange(s, 300, 700);
  if (queue.length === 0) return false;
  const roll = draws(s.seed, 'fury:frogs', s.stop, s.step - s.levelStep);
  for (let i = 0; i < g.level; i += 1) {
    const target = queue[Math.floor(roll() * queue.length)];
    if (!target) continue;
    const delay = DROP_TIME + i * 0.08;
    const d = lead(target, outOfReach(s) + 20, delay);
    s.strikes.push({
      at: s.time + delay,
      side: target.side,
      d,
      r: 64,
      echo: false,
      cause: 'gadget',
    });
    announce(s, g, target.side, target.side * d, delay);
  }
  return true;
}

type Fire = (s: FuryState, g: Gadget) => boolean;

/** What each machine does when it is due. The goose waits to be needed. */
const FIRE: Record<GadgetId, Fire | null> = {
  beans: fireProjectile,
  sheepish: fireProjectile,
  cod: punch,
  coil: zap,
  honk: null,
  fridge: dropFridge,
  frog: rainFrogs,
};

function landStrikes(s: FuryState) {
  for (let i = s.strikes.length - 1; i >= 0; i -= 1) {
    const strike = s.strikes[i];
    if (!strike || beforeDeadline(s.time, strike.at)) continue;
    s.strikes.splice(i, 1);
    explode(s, strike.side, strike.d, strike.r, !strike.echo, strike.cause);
  }
}

/** Seconds between offensive assists across the whole rack, even with every upgrade. */
export const CREW_INTERVAL = 8;

function longestWait(s: FuryState) {
  let first: Gadget | undefined;
  for (const g of s.gadgets) {
    if (g.id === 'honk' || beforeDeadline(s.time, g.next)) continue;
    if (!first || beforeDeadline(g.next, first.next)) first = g;
  }
  return first;
}

function waiting(s: FuryState) {
  const first = longestWait(s);
  if (first?.id !== 'frog' || s.freezer) return first;
  const fridge = s.gadgets.find(
    (g) => g.id === 'fridge' && !beforeDeadline(s.time, g.next),
  );
  if (!fridge) return first;
  const side = busier(s, 260, 680);
  return side && inRange(s, 300, 700, side === 1 ? -1 : 1).length
    ? fridge
    : first;
}

function buttercupBusy(s: FuryState) {
  const m = s.meter;
  return (
    m.special ||
    m.guard ||
    m.detonationTick !== undefined ||
    s.time < m.sweep.until
  );
}

/** Let committed attacks land. The oldest ready helper gets first refusal in a gap. */
export function stepGadgets(s: FuryState) {
  landStrikes(s);
  if (s.orders && !directedLane(s)) delete s.orders;
  runFreezer(s);
  if (beforeDeadline(s.time, s.crewAt ?? 0) || buttercupBusy(s)) return;
  const g = waiting(s);
  if (!g || !oppositionLeft(s)) return;
  const fired = FIRE[g.id]?.(s, g);
  reload(s, g, fired ? gadgetPeriod(g) : 1);
  if (fired) s.crewAt = nextBeat(s.grid, s.time + CREW_INTERVAL);
}

/** The guard goose takes a bite meant for the pony. True when it did. */
export function gooseGuards(s: FuryState, e: Enemy) {
  const goose = s.gadgets.find((gadget) => gadget.id === 'honk');
  if (!goose || beforeDeadline(s.time, goose.next) || e.hard) return false;
  goose.next = s.time + gadgetPeriod(goose) * s.grid.beat;
  aim(s, goose, e);
  s.pony.invuln = Math.max(s.pony.invuln, s.time + 0.5);
  if (e.kind === 'boss') retreat(e, s.time, PERCH);
  else slay(s, e, 'gadget', 'good');
  return true;
}
