import assert from 'node:assert/strict';
import test from 'node:test';
import { createGovernor } from '../src/index.ts';
import {
  type GovernorRow,
  playGovernor,
  tableOutcomes,
} from './support/governor-play.ts';

/** 120 Hz frames, one in twelve 12 ms: slow against 1.3 × 8.33 ms; 100 ms a cycle. */
const JANK_120 = [8, 8, 8, 8, 8, 8, 8, 8, 8, 8, 8, 12];
/*
 * Probes of the 1.3× and 1.1× ratios at 60 Hz: six 15 ms frames, a filler and
 * the probe, 125 ms a cycle, so every 2 s window holds 16 cycles and the
 * probe (one frame in eight) is its p95. Intervals count in quarter-ms bins,
 * read at their middle: a 21.25 ms frame reads as 21.375 ms.
 */
/** p95 21.375 ms, 1.28 × 16.67: not slow. */
const UNDER_SLOW_60 = [15, 15, 15, 15, 15, 15, 13.75, 21.25];
/** p95 21.875 ms, 1.31 × 16.67: slow. */
const OVER_SLOW_60 = [15, 15, 15, 15, 15, 15, 13.25, 21.75];
/** p95 18.125 ms, 1.09 × 16.67: fast. */
const UNDER_FAST_60 = [15, 15, 15, 15, 15, 15, 17, 18];
/** p95 18.625 ms, 1.12 × 16.67: not fast. */
const OVER_FAST_60 = [15, 15, 15, 15, 15, 15, 16.5, 18.5];
/**
 * 60 Hz frames, six in ten about two periods late, 250 ms a cycle: the median
 * 31.125 ms would snap to 30 Hz, but it is 1.93 × the 25th percentile
 * 16.125 ms, which snaps to 60 Hz, against which the p95 is slow.
 */
const MOSTLY_LATE_60 = [16, 31, 31, 16, 31, 16, 31, 31, 16, 31];
/** A 30 Hz display: every frame one 33.3 ms period. */
const DISPLAY_30 = [1000 / 30];
/** Two in three late: median 23.375 ms, 1.496 × the 25th percentile 15.625 ms, so the median sets 30 Hz. */
const MEDIAN_UNDER_1_5X = [15.625, 23.4375, 23.4375];
/** Two in three late: median 23.625 ms, 1.512 × the 25th percentile 15.625 ms, which sets 60 Hz. */
const MEDIAN_OVER_1_5X = [15.5, 23.5, 23.5];
/** Four in five late: the 25th percentile is late too, 1 × the median, which sets 30 Hz. */
const FOUR_IN_FIVE_LATE_60 = [16, 27.25, 27.25, 27.25, 27.25];
/**
 * 120 Hz frames with jitter: the 25th percentile 7.375 ms would snap to
 * 144 Hz, the median 8.625 ms snaps to 120, and the p95 9.375 ms is 1.125 ×
 * 8.33: neither slow nor fast.
 */
const JITTER_120 = [7.25, 8.5, 9.25];
/** 60 Hz frames, one in three a 218 ms hitch: under the 250 ms gap, so it counts as late. */
const HITCH_60 = [16, 16, 218];

/** `frames` played `times` over. */
const repeat = (frames: readonly number[], times: number): number[] =>
  Array.from({ length: times }, () => frames).flat();

/*
 * Probes of the p95 at 60 Hz: three on-time frames take 50 ms, as long as one
 * three-period hitch, so a 2 s window with h hitches holds 120 - 2h frames
 * and closes on a cycle's last frame. The p95 is the window's
 * ceil(0.95 × frames)-th interval.
 */
/** Three frames of one 60 Hz period on average, 50 ms in all. */
const PERIODS_60 = [16.5, 16.75, 16.75];
/** One 50 ms hitch in 22 frames, 400 ms a cycle: 5 of a window's 110 are late, and its p95, the 105th, is on time (a p96 would be late). */
const FIVE_IN_110_LATE_60 = [...repeat(PERIODS_60, 7), 50];
/** Three 50 ms hitches in 54 frames, 1 s a cycle: 6 of a window's 108 are late, and its p95, the 103rd, is late (a p94 would be on time). */
const SIX_IN_108_LATE_60 = [
  ...repeat(PERIODS_60, 6),
  50,
  ...repeat(PERIODS_60, 6),
  50,
  ...repeat(PERIODS_60, 5),
  50,
];
/** One frame in four on time, 100 ms a cycle: the 25th percentile is the 20th of a window's 80, on time, which sets 60 Hz (a 26th would be late and set 30 Hz). */
const QUARTER_ON_TIME_60 = [16, 28, 28, 28];
/** 20 frames in 81 on time, 2 s a cycle: the 25th percentile is the 21st, late, so the median sets 30 Hz (a 24th would be on time and set 60 Hz). */
const UNDER_A_QUARTER_ON_TIME_60 = [
  ...repeat([16], 20),
  ...repeat([27.5], 60),
  30,
];

/** How a window is judged: the rate it is held to and where slow and fast begin. */
const TABLE: readonly GovernorRow[] = [
  [
    {
      name: '218 ms hitches, under the gap, count as late',
      tier: 0,
      phases: [{ until: 14_000, every: HITCH_60 }],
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
      name: 'p95 at 1.28 × the target, from tier 0',
      tier: 0,
      phases: [{ until: 14_000, every: UNDER_SLOW_60 }],
    },
    { changes: [], hz: 60, pending: 'none' },
  ],
  [
    {
      name: 'p95 at 1.31 × the target, from tier 0',
      tier: 0,
      phases: [{ until: 14_000, every: OVER_SLOW_60 }],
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
      name: '5 hitches in 110 frames leave the p95 on time, from tier 0',
      tier: 0,
      phases: [{ until: 14_000, every: FIVE_IN_110_LATE_60 }],
    },
    { changes: [], hz: 60, pending: 'none' },
  ],
  [
    {
      name: '6 hitches in 108 frames make the p95 late, from tier 0',
      tier: 0,
      phases: [{ until: 14_000, every: SIX_IN_108_LATE_60 }],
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
      name: 'p95 at 1.09 × the target, from tier 1',
      tier: 1,
      phases: [{ until: 14_000, every: UNDER_FAST_60 }],
    },
    { changes: [[12_000, 0]], hz: 60, pending: 'none' },
  ],
  [
    {
      name: 'p95 at 1.12 × the target, from tier 1',
      tier: 1,
      phases: [{ until: 14_000, every: OVER_FAST_60 }],
    },
    { changes: [], hz: 60, pending: 'none' },
  ],
  [
    {
      name: '60 Hz with six frames in ten late, from the first frame',
      tier: 0,
      phases: [{ until: 14_000, every: MOSTLY_LATE_60 }],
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
      name: 'one frame in four on time is held to 60 Hz',
      tier: 0,
      phases: [{ until: 14_000, every: QUARTER_ON_TIME_60 }],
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
      name: '20 frames in 81 on time reads as a 30 Hz display',
      tier: 0,
      phases: [{ until: 14_000, every: UNDER_A_QUARTER_ON_TIME_60 }],
    },
    { changes: [], hz: 30, pending: 'none' },
  ],
  [
    {
      name: 'a 30 Hz display from the first frame',
      tier: 0,
      phases: [{ until: 14_000, every: DISPLAY_30 }],
    },
    { changes: [], hz: 30, pending: 'none' },
  ],
  [
    {
      name: 'median 1.496 × the 25th percentile',
      tier: 0,
      phases: [{ until: 14_000, every: MEDIAN_UNDER_1_5X }],
    },
    { changes: [], hz: 30, pending: 'none' },
  ],
  [
    {
      name: 'median 1.512 × the 25th percentile',
      tier: 0,
      phases: [{ until: 14_000, every: MEDIAN_OVER_1_5X }],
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
      name: 'four frames in five late reads as a 30 Hz display',
      tier: 0,
      phases: [{ until: 14_000, every: FOUR_IN_FIVE_LATE_60 }],
    },
    { changes: [], hz: 30, pending: 'none' },
  ],
  [
    {
      name: 'jittery 120 Hz stays 120, not 144',
      tier: 0,
      phases: [{ until: 14_000, every: JITTER_120 }],
    },
    { changes: [], hz: 120, pending: 'none' },
  ],
  [
    {
      name: 'jank at 120 Hz',
      tier: 0,
      phases: [{ until: 14_000, every: JANK_120 }],
    },
    {
      changes: [
        [4000, 1],
        [8000, 2],
        [12_000, 3],
      ],
      hz: 120,
      pending: 'none',
    },
  ],
];

void test('the window table: each window is held to its display rate, from its 25th percentile when most frames come late, and is slow when its p95 passes 1.3 × and fast when it stays under 1.1 × its period', () => {
  assert.deepEqual(...tableOutcomes(TABLE));
});

void test('a steady half-rate 90 Hz display holds the mobile tier on either side of the 22.25 ms bin boundary', () => {
  for (const every of [[1000 / 45], [22.24], [22.26], [22.2, 22.3, 22.2]]) {
    const { hz, changes, pending } = playGovernor({
      name: 'half rate',
      tier: 1,
      phases: [{ until: 30_000, every }],
    });
    assert.deepEqual([hz, changes, pending], [45, [], 'none'], String(every));
  }
});

void test('smooth 60 and 90 Hz earn quality while alternating or missed refreshes still cost quality', () => {
  const frame = 1000 / 90;
  const outcome = (every: number[]) => {
    const { hz, changes } = playGovernor({
      name: 'display intervals',
      tier: 1,
      phases: [{ until: 14_000, every }],
    });
    return [hz, changes.map(([, tier]) => tier)];
  };
  assert.deepEqual(outcome([1000 / 60]), [60, [0]]);
  assert.deepEqual(outcome([frame]), [90, [0]]);
  assert.deepEqual(outcome([frame, 2 * frame]), [90, [2, 3]]);
  // Both windows span exactly 2 s. Four missed slots leave p95 in
  // the steady bins. A fifth makes the 86th interval late.
  assert.deepEqual(outcome([...repeat([22], 86), ...repeat([27], 4)]), [
    45,
    [],
  ]);
  assert.deepEqual(outcome([...repeat([22], 85), ...repeat([26], 5)]), [
    60,
    [2, 3],
  ]);
});

void test('outside the steady half-rate window the median snaps to the nearest of 30, 60, 90, 120 and 144 Hz', () => {
  const rates = [40, 33, 25, 16, 13, 11, 8, 7, 5].map((every) => {
    const governor = createGovernor();
    for (let ms = 0; ms <= 2000 + every; ms += every) governor.frame(ms, true);
    return [every, governor.hz];
  });
  assert.deepEqual(rates, [
    [40, 30],
    [33, 30],
    [25, 30],
    [16, 60],
    [13, 90],
    [11, 90],
    [8, 120],
    [7, 144],
    [5, 144],
  ]);
});
