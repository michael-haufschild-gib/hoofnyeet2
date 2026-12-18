import { latestEntry } from './compose';
import { venueAt, type Venue } from '../content/venues';
import { TOURISTS } from '../gear/tourists';
import { SPAWN, STRIKE } from '../tuning';
import type { FuryState, Note } from '../types/types';

type Act = NonNullable<Venue['resident']>;
type Slot = { note: Note; quarter: number; free: boolean };
type Booking = {
  first: Slot;
  second?: Slot;
  side?: Note['side'];
  priority: number;
};

const GAP = SPAWN - STRIKE;
const WALK = 310;
const ROLL = 340;

function eligible(n: Note, stop: number) {
  if (n.kind !== 'grunt' || n.cloak || n.hp !== 1 || n.size !== 1) return false;
  // Leave the hat lesson alone. Later hard recruits keep their hats.
  return !n.hard || stop >= 15;
}

/** A mutator's extra immediately follows its original in twistChart. Keep both intact. */
function auditions(
  s: FuryState,
  notes: Note[],
  chart: Note[],
  start: number,
  speed: number,
) {
  const entry = Math.min(...chart.map(latestEntry));
  let original = 0;
  const rows = chart.map((note, i): Slot => {
    const next = chart[i + 1];
    const quarter = Math.round((4 * (note.at - start)) / s.grid.beat);
    const booked = notes[original] === note;
    if (booked) original += 1;
    const plain = booked && (!next || notes[original] === next);
    // Slowing a local down must never hold the whole wave back another beat.
    const room = note.at - GAP / Math.min(speed, note.v) - entry;
    const free = plain && eligible(note, s.stop) && room >= -1e-7;
    return { note, quarter, free };
  });
  return rows.sort((a, b) => a.quarter - b.quarter);
}

function rank(n: Note) {
  return n.actor in TOURISTS ? 0 : 8;
}

function pair(first: Slot, second: Slot): Booking | null {
  const gap = second.quarter - first.quarter;
  if (!second.free || gap < 2 || gap > 4) return null;
  // A tinned lead survives the gadgets. Its untinned mate can still be yanked.
  const bare = second.note.hard ? 0 : 24;
  const priority = rank(first.note) + rank(second.note) + bare;
  return { first, second, priority };
}

/**
 * A thrower's phrase puts every grunt in the opposite lane. One of those
 * walk-ons can lead the volley in the empty lane, a full beat clear of both
 * the planted thrower and its first round. The grunt keeps its original beat.
 */
function beforeVolley(rows: Slot[], first: Slot) {
  const owner = rows.find(
    ({ note, quarter }) =>
      note.kind === 'thrower' &&
      first.quarter - quarter >= 4 &&
      first.quarter - quarter <= 8,
  );
  if (!owner) return;
  const side = owner.note.side;
  const busy = rows.some(
    (n) =>
      n !== first &&
      n.note.side === side &&
      Math.abs(n.quarter - first.quarter) < 4,
  );
  return busy ? undefined : side;
}

function solo(rows: Slot[], first: Slot, act: Act): Booking {
  const side = act.kind === 'bellows' ? beforeVolley(rows, first) : undefined;
  const priority = rank(first.note) + (side ? 32 : 0);
  return { first, side, priority };
}

function cast(rows: Slot[], act: Act) {
  const options: Booking[] = [];
  for (const [i, first] of rows.entries()) {
    if (!first.free) continue;
    if (act.kind !== 'tandem') {
      options.push(solo(rows, first, act));
      continue;
    }
    const next = rows.find((n, j) => j > i && n.note.side === first.note.side);
    if (!next) continue;
    const both = pair(first, next);
    if (both) options.push(both);
  }
  return options;
}

function book(slot: Booking, act: Act, link: number) {
  const { first, second } = slot;
  const lead = first.note;
  lead.kind = act.kind;
  lead.actor = act.actor;
  if (slot.side) lead.side = slot.side;
  lead.v = Math.min(lead.v, act.kind === 'bearer' ? ROLL : WALK);
  if (!second || !act.partner) return;
  const mate = second.note;
  lead.link = link;
  mate.link = link;
  mate.kind = act.kind;
  mate.actor = act.partner;
  lead.v = Math.min(lead.v, mate.v);
  mate.v = lead.v;
}

/** Aim for one act every six beats, leaving space for the previous act to clear. */
function appearances(rows: Slot[], act: Act) {
  const choices = cast(rows, act);
  let next = 0;
  for (let start = 0; start < 96; start += 24) {
    const area = choices.filter(
      ({ first }) =>
        first.quarter >= Math.max(start, next) && first.quarter < start + 24,
    );
    const value = ({ first, priority }: Booking) =>
      priority - Math.abs(first.quarter - start - 8);
    const best = area.sort((a, b) => value(b) - value(a))[0];
    if (!best) continue;
    book(best, act, start + 1);
    next = (best.second ?? best.first).quarter + 10;
  }
}

/** Riders share the same floor timing. Let a spring or porter take the first ride. */
function lifts(rows: Slot[]) {
  let next = 0;
  for (let start = 0; start < 96; start += 24) {
    const area = rows.filter(
      ({ note, free, quarter }) =>
        free &&
        note.kind !== 'tandem' &&
        quarter >= Math.max(start, next) &&
        quarter < start + 24,
    );
    const rider = area.find(({ note }) => note.kind !== 'grunt') ?? area[0];
    if (!rider) continue;
    rider.note.lift = true;
    rider.note.v = Math.min(rider.note.v, WALK);
    next = rider.quarter + 10;
  }
}

/** Recast a few original wave slots without drawing again, moving a beat or adding a threat. */
export function castResidents(
  s: FuryState,
  notes: Note[],
  chart: Note[],
  start: number,
) {
  const { resident, physics } = venueAt(s.route, s.stop);
  if (!resident) return;
  const speed = resident.kind === 'bearer' && physics !== 'lift' ? ROLL : WALK;
  const rows = auditions(s, notes, chart, start, speed);
  appearances(rows, resident);
  if (physics === 'lift') lifts(rows);
}
