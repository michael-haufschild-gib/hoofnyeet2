import assert from 'node:assert/strict';
import test from 'node:test';
import { createGovernor } from '../src/index.ts';
import {
  type GovernorPhase,
  type GovernorRow,
  playGovernor,
  tableOutcomes,
} from './support/governor-play.ts';

/** 60 Hz frames on time: p95 16.125 ms, under 1.1 × 16.67. */
const SMOOTH_60 = [16];
/** 60 Hz frames, every tenth 56 ms late: p95 56 ms, past 1.3 × 16.67; 200 ms a cycle. */
const JANK_60 = [16, 16, 16, 16, 16, 16, 16, 16, 16, 56];
/** 20 ms frames on a 60 Hz target: p95 1.2 × the target, neither slow nor fast. */
const STEADY_60 = [20];

/** 2 s phases of `patterns` taken in turns up to `until` ms, one window each. */
const inTurns = (
  patterns: readonly (readonly number[])[],
  until: number,
): GovernorPhase[] =>
  Array.from({ length: until / 2000 }, (_, i) => ({
    until: (i + 1) * 2000,
    every: patterns[i % patterns.length] ?? SMOOTH_60,
  }));

/** When verdicts become changes: the two-window and 12 s runs, spacing, calm, loads and gaps. */
const TABLE: readonly GovernorRow[] = [
  [
    {
      name: 'smooth at tier 0',
      tier: 0,
      phases: [{ until: 30_000, every: SMOOTH_60 }],
    },
    { changes: [], hz: 60, pending: 'none' },
  ],
  [
    {
      name: 'jank, calm',
      tier: 0,
      phases: [{ until: 20_000, every: JANK_60 }],
    },
    {
      changes: [
        [4000, 1],
        [8000, 2],
        [12_000, 3],
      ],
      hz: 60,
      pending: 'none',
    },
  ],
  [
    {
      name: 'jank, calm from 5 s',
      tier: 0,
      phases: [{ until: 14_000, every: JANK_60 }],
      calm: (ms) => ms >= 5000,
    },
    {
      changes: [
        [5000, 1],
        [9000, 2],
        [13_000, 3],
      ],
      hz: 60,
      pending: 'none',
    },
  ],
  [
    {
      name: 'jank, never calm',
      tier: 0,
      phases: [{ until: 32_000, every: JANK_60 }],
      calm: () => false,
    },
    {
      changes: [
        [10_000, 1],
        [20_000, 2],
        [30_000, 3],
      ],
      hz: 60,
      pending: 'none',
    },
  ],
  [
    {
      name: 'jank, never calm, stopped while pending',
      tier: 0,
      phases: [{ until: 6000, every: JANK_60 }],
      calm: () => false,
    },
    { changes: [], hz: 60, pending: 'down' },
  ],
  [
    {
      name: 'smooth from tier 2',
      tier: 2,
      phases: [{ until: 30_000, every: SMOOTH_60 }],
    },
    {
      changes: [
        [12_000, 1],
        [24_000, 0],
      ],
      hz: 60,
      pending: 'none',
    },
  ],
  [
    {
      name: 'steady from tier 2',
      tier: 2,
      phases: [{ until: 30_000, every: STEADY_60 }],
    },
    { changes: [], hz: 60, pending: 'none' },
  ],
  [
    {
      name: 'a switch to steady 45 Hz cancels a pending promotion',
      tier: 1,
      phases: [
        { until: 12_000, every: SMOOTH_60 },
        { until: 30_000, every: [22.25] },
      ],
      calm: (ms) => ms > 15_000,
    },
    { changes: [], hz: 45, pending: 'none' },
  ],
  [
    {
      name: 'jank then smooth',
      tier: 0,
      phases: [
        { until: 4000, every: JANK_60 },
        { until: 30_000, every: SMOOTH_60 },
      ],
    },
    {
      changes: [
        [4000, 1],
        [24_000, 0],
      ],
      hz: 60,
      pending: 'none',
    },
  ],
  [
    {
      name: 'smooth then jank, never calm',
      tier: 1,
      phases: [
        { until: 12_000, every: SMOOTH_60 },
        { until: 24_000, every: JANK_60 },
      ],
      calm: () => false,
    },
    { changes: [[22_000, 2]], hz: 60, pending: 'none' },
  ],
  [
    {
      name: 'smooth, then one slow window, then steady, never calm',
      tier: 1,
      phases: [
        { until: 12_000, every: SMOOTH_60 },
        { until: 14_000, every: JANK_60 },
        { until: 24_000, every: STEADY_60 },
      ],
      calm: () => false,
    },
    { changes: [], hz: 60, pending: 'none' },
  ],
  [
    {
      name: 'fast and neutral windows in turns from tier 1: a neutral window ends a fast run',
      tier: 1,
      phases: inTurns([SMOOTH_60, STEADY_60], 40_000),
    },
    { changes: [], hz: 60, pending: 'none' },
  ],
  [
    {
      name: 'slow, neutral, slow, then neutral: a neutral window ends a slow run',
      tier: 0,
      phases: [
        { until: 2000, every: JANK_60 },
        { until: 4000, every: STEADY_60 },
        { until: 6000, every: JANK_60 },
        { until: 10_000, every: STEADY_60 },
      ],
    },
    { changes: [], hz: 60, pending: 'none' },
  ],
  [
    {
      name: 'smooth to 10 s, one slow window, then smooth from tier 1: the slow window restarts the 12 s run',
      tier: 1,
      phases: [
        { until: 10_000, every: SMOOTH_60 },
        { until: 12_000, every: JANK_60 },
        { until: 30_000, every: SMOOTH_60 },
      ],
    },
    { changes: [[24_000, 0]], hz: 60, pending: 'none' },
  ],
  [
    {
      name: 'slow and fast windows in turns from tier 0: a fast window ends a slow run',
      tier: 0,
      phases: inTurns([JANK_60, SMOOTH_60], 20_000),
    },
    { changes: [], hz: 60, pending: 'none' },
  ],
  [
    {
      name: 'jank to 20 s, then smooth from tier 3: jank at tier 3 proposes nothing, so no step down delays the climb',
      tier: 3,
      phases: [
        { until: 20_000, every: JANK_60 },
        { until: 45_000, every: SMOOTH_60 },
      ],
    },
    {
      changes: [
        [32_000, 2],
        [44_000, 1],
      ],
      hz: 60,
      pending: 'none',
    },
  ],
  [
    {
      name: 'jank with a load at 3 s',
      tier: 0,
      phases: [{ until: 12_000, every: JANK_60 }],
      loads: [3000],
    },
    { changes: [[10_000, 1]], hz: 60, pending: 'none' },
  ],
  [
    {
      name: 'jank, never calm, a load at 7 s',
      tier: 0,
      phases: [{ until: 22_000, every: JANK_60 }],
      calm: () => false,
      loads: [7000],
    },
    { changes: [[20_000, 1]], hz: 60, pending: 'none' },
  ],
  [
    {
      name: 'jank around a 1 s gap',
      tier: 0,
      phases: [
        { until: 2000, every: JANK_60 },
        { gap: 1000 },
        { until: 6000, every: JANK_60 },
      ],
    },
    { changes: [[5000, 1]], hz: 60, pending: 'none' },
  ],
  [
    {
      name: 'jank around a 300 ms gap',
      tier: 0,
      phases: [
        { until: 2000, every: JANK_60 },
        { gap: 300 },
        { until: 6000, every: JANK_60 },
      ],
    },
    { changes: [[4300, 1]], hz: 60, pending: 'none' },
  ],
];

void test('the governor table: each frame pattern, calm and load script moves the tier exactly as design §3.4 says', () => {
  assert.deepEqual(...tableOutcomes(TABLE));
});

void test('a new governor starts at tier 0 with no target rate, or at the tier it is given, and 60 Hz frames each stamped twice for 14 s change nothing and read 60 Hz', () => {
  const fresh = createGovernor();
  assert.deepEqual([fresh.tier, fresh.hz, fresh.pending], [0, 0, 'none']);
  const wary = createGovernor(3);
  assert.equal(wary.frame(0, true), 3);
  assert.equal(wary.frame(0, true), 3);
  assert.deepEqual([wary.tier, wary.hz], [3, 0]);
  const twice = playGovernor({
    name: 'each stamp twice',
    tier: 0,
    phases: [{ until: 14_000, every: [16, 0] }],
  });
  assert.deepEqual([twice.changes, twice.hz, twice.pending], [[], 60, 'none']);
});
