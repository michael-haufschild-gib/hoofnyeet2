import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { entryTime, latestEntry } from '../src/sim/chart/compose';
import { applyFury, type FuryAction } from '../src/sim/def';
import type { FuryOptions } from '../src/sim/fresh';
import { bossAt, WAVES } from '../src/sim/content/realms';
import { createFury, stepFury } from '../src/sim/sim';
import { RULES, SPAWN, STEP } from '../src/sim/tuning';
import type {
  Checkpoint,
  Enemy,
  FuryState,
  Note,
} from '../src/sim/types/types';
import { bossBout, firstExchange } from './combat/late-cast';
import { perfectBot } from './support/fury-bot';

/** The level starts the resumed goldens begin at: late laps, every mutator. */
const CHECKPOINTS: Checkpoint[] = JSON.parse(
  readFileSync(
    new URL('fixtures/fury-checkpoints.json', import.meta.url),
    'utf8',
  ),
).checkpoints;

/** Runs that meet every attacker kind: three seeds, then each golden checkpoint. */
const RUNS: { options: FuryOptions; levels: number }[] = [
  ...[11, 2024, 90210].map((seed) => ({ options: { seed }, levels: 12 })),
  ...CHECKPOINTS.map((resume) => ({
    options: { seed: resume.seed, resume },
    levels: resume.stop === 12 ? 4 : 1,
  })),
];

/**
 * Plays `levels` levels from `options` with the perfect bot, showing `look`
 * the run after every step, events and all, and returns the run where it
 * stopped.
 */
function play(
  options: FuryOptions,
  levels: number,
  look: (s: FuryState) => void,
) {
  const s = createFury(options);
  const last = s.stop + levels;
  const act = (action: FuryAction) => applyFury(s, action);
  while (s.stop < last && s.phase !== 'dead' && s.time < levels * 120) {
    stepFury(s);
    look(s);
    s.events.length = 0;
    perfectBot(s, act);
  }
  assert.equal(s.stop, last);
  return s;
}

function runway(e: Enemy, boss: Enemy) {
  if (e.job === 'union' && boss.bout?.kind === 'hatch') {
    const rear = e.path.type === 'arc' && e.path.span === 0.56 - 0.18;
    return {
      x: 205,
      y: 75,
      apex: 112,
      wait: rear ? 0.18 : 0,
      span: rear ? 0.56 - 0.18 : 0.34,
      lane: 1,
    };
  }
  if (e.job === 'support' && boss.bout?.kind === 'tower') {
    if (e.path.type === 'arc' && e.path.from === 304 * boss.side)
      return { x: 304, y: 48, apex: 180, wait: 0, span: 0.56, lane: -1 };
    return { x: 196, y: 48, apex: 102, wait: 0, span: 0.34, lane: 1 };
  }
  return null;
}

// Unlike a shot, this is a real employee. Require both the authored origin
// and the exact same position from the normal placement on its birth tick.
function crewOrigin(s: FuryState, e: Enemy) {
  const boss = s.enemies.find((owner) => owner.uid === e.owner);
  if (!boss || boss.kind !== 'boss' || boss.d !== 250 || boss.hp <= 0)
    return 'staff without a living boss at the perch';
  if (boss.actor !== bossAt(s.route, s.stop).actor)
    return 'staff sent out by the wrong boss';
  if (e.kind !== 'grunt' && e.kind !== 'runner') return 'invalid staff';
  const path = e.path;
  if (path.type !== 'arc' || e.born !== s.time) return 'unannounced release';
  const arc = runway(e, boss);
  if (!arc) return 'wrong job for this boss';
  if (path.from !== arc.x * boss.side || path.fromY !== arc.y)
    return 'missed the physical door or support';
  if (
    path.at !== s.time + arc.wait ||
    path.span !== arc.span ||
    path.apex !== arc.apex
  )
    return 'wrong launch time or flight';
  if (path.to * boss.side * arc.lane <= 0) return 'wrong landing lane';
  return e.x === path.from &&
    e.side === boss.side &&
    e.y === arc.y &&
    e.d === arc.x
    ? null
    : 'wrong launch position';
}

/**
 * Why an attacker that has just spawned would be unfair to meet, or null.
 * It must walk in from SPAWN, the edge of the world beyond every screen
 * Fury supports (at most one step's travel inside it), or be launched by a
 * visible attacker from the muzzle, hatch or shoulder.
 */
function unfairEntry(s: FuryState, e: Enemy) {
  if (e.job) return crewOrigin(s, e);
  if (e.kind === 'shot') {
    const owner = s.enemies.find((other) => other.uid === e.owner);
    return owner && owner.d < SPAWN ? null : 'a shot nobody on the field threw';
  }
  if (e.d >= SPAWN - e.v * STEP) return null;
  return `a ${e.kind} on a ${e.path.type} path first seen ${e.d.toFixed(0)} out`;
}

void test('every entrant across six first tours and all resumed golden checkpoints walks on from outside the stage or launches from a real owner', () => {
  const unfair = new Map<string, number>();
  const kinds = new Set<string>();
  let lobs = 0;
  let jobs = 0;
  // More melee openers mean fewer shots. Keep the full flight sample as well as the crews.
  const more = [820, 1007, 71933].map((seed) => ({
    options: { seed },
    levels: 12,
  }));
  for (const { options, levels } of [...RUNS, ...more])
    play(options, levels, (s) => {
      for (const ev of s.events) {
        const e =
          ev.type === 'spawn' && s.enemies.find((x) => x.uid === ev.uid);
        if (!e) continue;
        kinds.add(e.kind);
        if (e.kind === 'shot') lobs += 1;
        if (e.job) jobs++;
        const why = unfairEntry(s, e);
        if (why) unfair.set(why, (unfair.get(why) ?? 0) + 1);
      }
    });
  assert.deepEqual([...unfair].slice(0, 6), []);
  assert.deepEqual([...kinds].sort(), [
    'bearer',
    'bellows',
    'bomber',
    'boss',
    'dodger',
    'flyer',
    'grunt',
    'pinata',
    'runner',
    'shot',
    'spring',
    'tandem',
    'tank',
    'thrower',
    'vip',
  ]);
  assert.ok(lobs > 100, 'only ' + lobs + ' shots were lobbed');
  assert.ok(jobs > 40, 'only ' + jobs + ' paid extras entered');
});

void test('only a paid runner or grunt leaving its living boss at the exact hatch or shoulder passes the entrance check', () => {
  for (const stop of [3, 4]) {
    const { s, host } = bossBout(stop);
    firstExchange(s, host);
    const crew = s.enemies.filter((e) => e.job);
    assert.equal(crew.length, 2);
    for (const worker of crew) {
      const arc = worker.path;
      if (arc.type !== 'arc' || !arc.fromY) assert.fail('Missing outgoing hop');
      assert.equal(unfairEntry(s, worker), null);
      const options: [Partial<Enemy>, string][] = [
        [{ owner: host.uid + 5 }, 'staff without a living boss at the perch'],
        [{ kind: 'tank' }, 'invalid staff'],
        [
          { job: worker.job === 'union' ? 'support' : 'union' },
          'wrong job for this boss',
        ],
        [{ path: { type: 'march' } }, 'unannounced release'],
        [
          { path: { ...arc, at: arc.at - 0.01 } },
          'wrong launch time or flight',
        ],
        [
          { path: { ...arc, apex: arc.apex + 1 } },
          'wrong launch time or flight',
        ],
        [
          { path: { ...arc, span: arc.span - 0.01 } },
          'wrong launch time or flight',
        ],
        [{ path: { ...arc, to: -arc.to } }, 'wrong landing lane'],
        [{ side: host.side === 1 ? -1 : 1 }, 'wrong launch position'],
        [
          { path: { ...arc, from: arc.from - 1 } },
          'missed the physical door or support',
        ],
        [
          { path: { ...arc, fromY: arc.fromY + 1 } },
          'missed the physical door or support',
        ],
        [{ x: worker.x + 1 }, 'wrong launch position'],
        [{ y: worker.y - 1 }, 'wrong launch position'],
        [{ d: worker.d - 1 }, 'wrong launch position'],
        [{ born: worker.born - STEP }, 'unannounced release'],
      ];
      for (const [bad, reason] of options)
        assert.equal(unfairEntry(s, { ...worker, ...bad }), reason);
    }
    host.hp = 0;
    for (const worker of crew)
      assert.equal(
        unfairEntry(s, worker),
        'staff without a living boss at the perch',
      );
  }
});

/** How a freshly charted attacker breaks the schedule's promise, or null. */
function lateNote(note: Note, open: number) {
  const label = `a ${note.kind} due at ${note.at.toFixed(3)}`;
  if (latestEntry(note) < open - 1e-9)
    return label + ' cannot walk in from SPAWN in time at its own speed';
  if (entryTime(note) < open - 1e-9) return label + ' would enter too soon';
  const hurried = note.kind === 'runner' || note.kind === 'flyer';
  if (note.lead !== undefined && !hurried) return label + ' was hurried';
  return null;
}

void test('waves and escorts are charted only as late as their attackers need: each can walk in from SPAWN at its own speed or slower, entering a quarter second or more after the chart is written, runners and flyers are hurried in rather than holding a wave back, and no wave would fit a beat sooner', () => {
  const late: string[] = [];
  let waves = 0;
  let hurried = 0;
  for (const { options, levels } of RUNS) {
    const charted = new Set<Note>();
    play(options, levels, (s) => {
      const fresh = s.chart.filter((note) => !charted.has(note));
      if (fresh.length === 0) return;
      for (const note of fresh) charted.add(note);
      const open = s.time + 0.25;
      for (const note of fresh) {
        const why = lateNote(note, open);
        if (why) late.push(why);
        if (note.lead !== undefined) hurried += 1;
      }
      if (!s.events.some((ev) => ev.type === 'wave' && !ev.boss)) return;
      waves += 1;
      const room = Math.min(...fresh.map(latestEntry)) - open;
      if (room >= s.grid.beat) late.push(`a wave held ${room.toFixed(3)} s`);
    });
  }
  assert.deepEqual(late.slice(0, 6), []);
  const levels = RUNS.reduce((sum, run) => sum + run.levels, 0);
  assert.equal(waves, levels * WAVES);
  assert.ok(
    hurried > 20,
    'only ' + hurried + ' runners and flyers were hurried',
  );
});

/** One row of the balance sweep: a skill's seconds to clear one level, over the seeds that cleared it. */
interface SweepRow {
  level: number;
  seconds: { n: number; mean: number; lo: number; hi: number } | null;
}

/**
 * games/fury/scripts/fury-balance.mjs --json --seeds 200 as last recorded:
 * its bots of six skills play the first 12 levels of 200 seeds, each level
 * from its checkpoint, a death retrying it.
 */
const SWEEP: {
  rules: number;
  seeds: { count: number };
  skills: Record<string, SweepRow[]>;
} = JSON.parse(
  readFileSync(new URL('golden/fury/balance.json', import.meta.url), 'utf8'),
);

/**
 * Seconds to clear a level that W0's balance sweep spanned (balance.json as
 * recorded at rules 1): the lowest 95 % bound of any skill and level (expert,
 * level 2) and the highest (novice, level 6).
 */
const W0_LEVEL_SECONDS = { lo: 23.4613, hi: 39.5224 };

void test('levels last about 30 s: in the balance sweep recorded at the current rules, each of its six skills clears each of the first 12 levels of 200 seeds in 23.5 to 39.5 s on average, the span W0 measured', () => {
  assert.equal(
    SWEEP.rules,
    RULES,
    'balance.json was swept at other rules: re-record it with node --import tsx games/fury/scripts/fury-balance.mjs --json --seeds 200',
  );
  assert.equal(SWEEP.seeds.count, 200);
  const skills = ['masher', 'novice', 'casual', 'skilled', 'expert', 'perfect'];
  assert.deepEqual(Object.keys(SWEEP.skills), skills);
  const { lo, hi } = W0_LEVEL_SECONDS;
  const outside: string[] = [];
  for (const [skill, rows] of Object.entries(SWEEP.skills)) {
    assert.deepEqual(
      rows.map((row) => row.level),
      [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12],
      skill,
    );
    for (const { level, seconds } of rows) {
      const mean = seconds?.mean ?? Number.NaN;
      if (!(mean >= lo && mean <= hi))
        outside.push(`${skill} level ${level} takes ${mean} s`);
    }
  }
  assert.deepEqual(outside, []);
});
