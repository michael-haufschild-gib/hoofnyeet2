import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { entryTime, latestEntry } from '../src/sim/chart/compose';
import { applyFury, type FuryAction } from '../src/sim/def';
import type { FuryOptions } from '../src/sim/fresh';
import { WAVES } from '../src/sim/content/realms';
import { createFury, stepFury } from '../src/sim/sim';
import { RULES, SPAWN, STEP } from '../src/sim/tuning';
import type {
  Checkpoint,
  Enemy,
  FuryState,
  Note,
} from '../src/sim/types/types';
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

/**
 * Why an attacker that has just spawned would be unfair to meet, or null.
 * It must walk in from SPAWN, the edge of the world beyond every screen
 * Fury supports (at most one step's travel inside it), or be a shot lobbed by
 * an attacker already standing on the field.
 */
function unfairEntry(s: FuryState, e: Enemy) {
  if (e.kind === 'shot') {
    const owner = s.enemies.find((other) => other.uid === e.owner);
    return owner && owner.d < SPAWN ? null : 'a shot nobody on the field threw';
  }
  if (e.d >= SPAWN - e.v * STEP) return null;
  return `a ${e.kind} on a ${e.path.type} path first seen ${e.d.toFixed(0)} out`;
}

void test('every attacker the perfect bot meets in 12 levels of seeds 11, 2024 and 90210 and from each resumed golden checkpoint walks in from beyond every screen or is lobbed by an attacker on the field', () => {
  const unfair = new Map<string, number>();
  const kinds = new Set<string>();
  let lobs = 0;
  for (const { options, levels } of RUNS)
    play(options, levels, (s) => {
      for (const ev of s.events) {
        const e =
          ev.type === 'spawn' && s.enemies.find((x) => x.uid === ev.uid);
        if (!e) continue;
        kinds.add(e.kind);
        if (e.kind === 'shot') lobs += 1;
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
