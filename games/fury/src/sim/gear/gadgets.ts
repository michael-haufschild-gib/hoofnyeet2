import { explode, PERCH, wound } from '../combat/blast';
import { draws } from '../draws';
import { nextBeat, retreat } from '../combat/paths';
import type { PerkId } from '../types/perk-ids';
import { GADGET_LEVELS, GADGETS, type GadgetId } from './perks';
import { slay } from '../combat/slay';
import { BLAST, DRIVE_SPAN } from '../tuning';
import type { Enemy, FuryState, Gadget, Side } from '../types/types';

/** Beats between firings at each level. */
const PERIOD: Record<GadgetId, readonly [number, number, number]> = {
  beans: [10, 8, 6],
  sheepish: [14, 11, 8],
  cod: [8, 6, 5],
  coil: [7, 5, 4],
  honk: [24, 18, 12],
  fridge: [18, 15, 12],
  frog: [14, 11, 8],
};

/**
 * Machines leave everything this close alone: it is the pony's to kick, and a
 * kick that lands on thin air costs the streak.
 */
const HANDS_OFF = 205;

/** Seconds something dropped from the sky takes to land. */
export const DROP_TIME = 0.5;

/** Beats a machine rests between firings at its level. */
export function gadgetPeriod(gadget: Gadget) {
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
        next: 2 + out.length * 0.9,
      });
  }
  return out;
}

/** Adds a machine to the run, or upgrades the one it already carries. */
export function installGadget(s: FuryState, id: GadgetId) {
  const held = s.gadgets.find((gadget) => gadget.id === id);
  if (held) held.level = Math.min(GADGET_LEVELS, held.level + 1);
  else s.gadgets.push({ id, level: 1, next: s.time });
}

/** True for attackers a machine may hit. */
function prey(e: Enemy) {
  if (e.kind === 'vip' || e.kind === 'pinata' || e.kind === 'shot')
    return false;
  if (e.hard) return false;
  return e.path.type !== 'arc' && e.path.type !== 'hold' && !e.crossed;
}

/** Prey between two distances, nearest first. */
function inRange(s: FuryState, near: number, far: number, side?: Side) {
  return s.enemies
    .filter((e) => prey(e) && e.d >= near && e.d <= far)
    .filter((e) => side === undefined || e.side === side)
    .sort((a, b) => a.d - b.d);
}

/** The side with more prey in a band, or 0 when the band is empty. */
function busier(s: FuryState, near: number, far: number): Side | 0 {
  const all = inRange(s, near, far);
  const first = all[0];
  if (!first) return 0;
  const left = all.filter((e) => e.side === -1).length;
  if (left * 2 === all.length) return first.side;
  return left * 2 > all.length ? -1 : 1;
}

function announce(s: FuryState, g: Gadget, side: Side, x: number, delay = 0) {
  s.events.push({ type: 'gadget', id: g.id, side, x, delay });
}

function fart(s: FuryState, g: Gadget) {
  const side = busier(s, HANDS_OFF, 560);
  if (side === 0) return false;
  s.uid += 1;
  s.missiles.push({
    uid: s.uid,
    kind: 'gas',
    side,
    d: HANDS_OFF,
    end: 420 + g.level * 90,
    pierce: g.level,
    chain: 0,
    big: false,
    bounced: true,
    actor: 'sheep',
  });
  announce(s, g, side, side * 40);
  return true;
}

function fireSheep(s: FuryState, g: Gadget) {
  const side = busier(s, HANDS_OFF, 700);
  if (side === 0) return false;
  s.uid += 1;
  s.missiles.push({
    uid: s.uid,
    kind: 'drive',
    side,
    d: HANDS_OFF,
    end: HANDS_OFF + DRIVE_SPAN * 1.5 * s.mods.driveSpan,
    pierce: 1 + g.level,
    chain: 0,
    big: false,
    bounced: false,
    actor: 'sheep',
  });
  announce(s, g, side, side * 50);
  return true;
}

function punch(s: FuryState, g: Gadget) {
  const target = inRange(s, HANDS_OFF, 280 + g.level * 40)[0];
  if (!target) return false;
  announce(s, g, target.side, target.x);
  wound(s, target, g.level >= GADGET_LEVELS ? 2 : 1, 'gadget', 'good');
  return true;
}

function zap(s: FuryState, g: Gadget) {
  const targets = inRange(s, HANDS_OFF, 640).slice(-Math.ceil(g.level / 2));
  for (const target of targets) {
    announce(s, g, target.side, target.x);
    wound(s, target, 1, 'gadget', 'good');
  }
  return targets.length > 0;
}

/** Where a walker will be when something dropped now lands on it. */
function lead(e: Enemy, floor: number) {
  return Math.max(floor, e.d - e.v * DROP_TIME);
}

function dropFridge(s: FuryState, g: Gadget) {
  const side = busier(s, 260, 680);
  if (side === 0) return false;
  const queue = inRange(s, 260, 680, side);
  const middle = queue[Math.floor(queue.length / 2)];
  if (!middle) return false;
  const d = lead(middle, HANDS_OFF + 30);
  const r = BLAST * (0.9 + g.level * 0.15);
  s.strikes.push({ at: s.time + DROP_TIME, side, d, r, echo: false });
  announce(s, g, side, side * d, DROP_TIME);
  return true;
}

function rainFrogs(s: FuryState, g: Gadget) {
  const queue = inRange(s, 300, 700);
  if (queue.length === 0) return false;
  const roll = draws(s.seed, 'fury:frogs', s.stop, s.step - s.levelStep);
  for (let i = 0; i < g.level; i += 1) {
    const target = queue[Math.floor(roll() * queue.length)];
    if (!target) continue;
    const d = lead(target, HANDS_OFF + 20);
    const delay = DROP_TIME + i * 0.08;
    s.strikes.push({
      at: s.time + delay,
      side: target.side,
      d,
      r: 64,
      echo: false,
    });
    announce(s, g, target.side, target.side * d, delay);
  }
  return true;
}

type Fire = (s: FuryState, g: Gadget) => boolean;

/** What each machine does when it is due. The goose waits to be needed. */
const FIRE: Record<GadgetId, Fire | null> = {
  beans: fart,
  sheepish: fireSheep,
  cod: punch,
  coil: zap,
  honk: null,
  fridge: dropFridge,
  frog: rainFrogs,
};

function landStrikes(s: FuryState) {
  for (let i = s.strikes.length - 1; i >= 0; i -= 1) {
    const strike = s.strikes[i];
    if (!strike || strike.at > s.time) continue;
    s.strikes.splice(i, 1);
    explode(s, strike.side, strike.d, strike.r, !strike.echo);
  }
}

/** Fires every machine that is due and lands whatever is already falling. */
export function stepGadgets(s: FuryState) {
  landStrikes(s);
  if (s.phase !== 'wave' && s.phase !== 'boss') return;
  for (const gadget of s.gadgets) {
    const fire = FIRE[gadget.id];
    if (!fire || s.time < gadget.next) continue;
    const beats = fire(s, gadget) ? gadgetPeriod(gadget) : 1;
    gadget.next = nextBeat(s.grid, s.time + (beats - 0.5) * s.grid.beat);
  }
}

/** The guard goose takes a bite meant for the pony. True when it did. */
export function gooseGuards(s: FuryState, e: Enemy) {
  const goose = s.gadgets.find((gadget) => gadget.id === 'honk');
  if (!goose || s.time < goose.next || e.hard) return false;
  goose.next = s.time + gadgetPeriod(goose) * s.grid.beat;
  announce(s, goose, e.side, e.x);
  s.pony.invuln = Math.max(s.pony.invuln, s.time + 0.5);
  if (e.kind === 'boss') retreat(e, s.time, PERCH);
  else slay(s, e, 'gadget', 'good');
  return true;
}
