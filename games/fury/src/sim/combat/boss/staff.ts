import { STRIKE } from '../../tuning';
import type { Enemy, FuryState, Note, Side } from '../../types/types';

function loose(n: Note) {
  return (n.kind === 'grunt' || n.kind === 'runner') && !n.riders && !n.link;
}

function ticket(s: FuryState) {
  for (let i = 0; i < s.chart.length; i++) {
    const n = s.chart[i];
    if (n && loose(n)) return i;
  }
  return -1;
}

function free(s: FuryState, side: Side, at: number) {
  for (const e of s.enemies) {
    if (e.parade || e.side !== side) continue;
    if (Math.abs(at - e.at) < 0.21) return false;
  }
  for (const n of s.chart)
    if (n.side === side && Math.abs(at - n.at) < 0.21) return false;
  return true;
}

function hasPriority(s: FuryState, e: Enemy) {
  if (e.kind === 'pinata' || e.kind === 'vip') return true;
  return e.job !== undefined && e.born < s.time;
}

function draftable(s: FuryState, owner: Enemy) {
  const b = owner.bout;
  if (b?.kind !== 'tower' && b?.kind !== 'hatch') return false;
  if (b.kind === 'tower' && (!b.tier || b.lean)) return false;
  if (b.kind === 'hatch' && b.move === 'jammed') return false;
  if (s.chart.length < 2 || s.enemies.length >= 12) return false;
  return !s.enemies.some((e) => hasPriority(s, e));
}

const CARRIER = { from: 196, y: 48, apex: 102, wait: 0, span: 0.34, land: 0 };
const OPPOSITE = {
  from: 304,
  y: 48,
  apex: 180,
  wait: 0,
  span: 0.56,
  land: 161,
};
const DOORMAN = { from: 205, y: 75, apex: 112, wait: 0, span: 0.34, land: 0 };
const DEPUTY = {
  from: 205,
  y: 75,
  apex: 112,
  wait: 0.18,
  span: 0.56 - 0.18,
  land: 196,
};

function departure(tower: boolean, rear: boolean) {
  if (tower) return rear ? OPPOSITE : CARRIER;
  return rear ? DEPUTY : DOORMAN;
}

function landSide(side: Side, opposite: boolean): Side {
  if (!opposite) return side;
  return side === 1 ? -1 : 1;
}

type Recruit = Omit<
  Enemy,
  'uid' | 'born' | 'x' | 'y' | 'd' | 'shove' | 'maxHp'
>;

/** Two paid extras at most. Leave at least one ticket on the chart so a
 * work stoppage cannot buy more escorts by bringing a new wave forward. */
export function hireEscort(
  s: FuryState,
  owner: Enemy,
  rear: boolean,
  due: number,
  pace: number,
): Recruit | undefined {
  if (!draftable(s, owner)) return;
  const index = ticket(s);
  if (index < 0) return;
  const n = s.chart[index];
  if (!n) return;
  const tower = owner.bout?.kind === 'tower';
  const side = landSide(owner.side, tower && rear);
  const exit = departure(tower, rear);
  const at = due + (rear ? 0.34 : 0);
  if (!free(s, side, at)) return;
  s.chart.splice(index, 1);
  const run = at - s.time - exit.span - exit.wait;
  const land = rear ? exit.land : STRIKE + pace * run;
  if (owner.bout?.kind === 'hatch') owner.bout.sent++;
  return {
    kind: n.kind,
    job: tower ? 'support' : 'union',
    actor: n.actor,
    side,
    at,
    owner: owner.uid,
    path: {
      type: 'arc',
      at: s.time + exit.wait,
      span: exit.span,
      from: owner.side * exit.from,
      fromY: exit.y,
      apex: exit.apex,
      to: side * land,
    },
    v: (land - STRIKE) / run,
    next: 0,
    count: 0,
    hp: n.hp,
    ...(n.hard ? { hard: true } : {}),
    flips: 0,
    ammo: 0,
    cloak: false,
    wait: false,
    size: n.size,
    crossed: false,
  };
}
