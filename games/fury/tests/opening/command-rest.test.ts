import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { decodeSave, encodeSave } from '../../../../packages/core/src/index';
import { bankFuryRun, holdsFuryCheckpoint } from '../../src/progress';
import { defaultFurySave, FURY_SAVE, parseFurySave } from '../../src/save/save';
import { specialCharge, nextSpecial } from '../../src/sim/combat/charge';
import {
  COMMAND_REST_TICKS,
  commandRestTicks,
} from '../../src/sim/types/footwork';
import { createFury } from '../../src/sim/sim';
import type { FuryState } from '../../src/sim/types/types';
import { playButtons } from '../combat/entrants';
import { playFury, standStill } from '../support/fury-bot';

const seed = 2641;
const first = 'LLRR.LL';
const other = 'LRRL.RR';

function crossing(ticks: number) {
  const resume = { ...createFury({ seed }).checkpoint, stop: 43 };
  const live = createFury({ seed, resume });
  playFury(live, (s) => s.phase === 'travel');
  assert.equal(live.phase, 'travel');
  assert.ok(live.tally.hits >= 12);
  live.tally.lastSpecial = { atHit: live.tally.hits - 12, uses: 1 };
  live.meter.resting = [
    { code: first, ticks },
    { code: other, ticks: COMMAND_REST_TICKS },
  ];
  live.tally.recent = [first, other, first];
  const saved = bankFuryRun({ ...defaultFurySave(), run: resume }, live, false);
  const data = encodeSave(FURY_SAVE, saved);
  const loaded = decodeSave(FURY_SAVE, () => data).value;
  playFury(live, (s) => s.phase === 'intro');
  return { live, saved, loaded };
}

function starter(s: FuryState) {
  playFury(s, (state) => state.phase === 'wave');
  assert.equal(s.phase, 'wave');
  s.grid.beat = 1 / 3;
  for (const pad of ['L', 'L', 'P'] as const) {
    playButtons(s, pad);
    for (let t = 1; t < 20; t++) playButtons(s);
  }
  return playButtons(s, 'S').filter(
    (e) => e.type === 'switchTricks' || e.type === 'special',
  );
}

void test('travel and Continue block the last cooling tick and launch on the first free tick without spending the partial bank', () => {
  for (const ticks of [62, 61]) {
    const { live, saved, loaded } = crossing(ticks);
    const entry = loaded.run;
    if (!entry) assert.fail('Missing entry');
    assert.deepEqual(live.checkpoint, entry);
    assert.deepEqual(saved.run, entry);
    const expected = [
      { code: first, ticks },
      { code: other, ticks: COMMAND_REST_TICKS },
    ];
    assert.deepEqual(entry.resting, expected);
    const cold = createFury({ seed, resume: entry });
    for (const s of [live, cold]) {
      assert.equal(specialCharge(s), 12);
      const id = nextSpecial(s);
      const result = starter(s);
      if (ticks === 62)
        assert.deepEqual(result, [
          { type: 'switchTricks', code: first, side: -1 },
        ]);
      else
        assert.deepEqual(result, [
          {
            type: 'special',
            stage: 'fire',
            id,
            footwork: { code: first, side: -1 },
          },
        ]);
      assert.equal(specialCharge(s), 12);
      assert.deepEqual(s.checkpoint.resting, expected);
    }
    assert.deepEqual(entry.resting, expected);
  }
});

void test('a death restores only entry rests and move history through Again and Continue including the countdown', () => {
  const { live, loaded } = crossing(61);
  const entry = loaded.run;
  if (!entry) assert.fail('Missing entry');
  starter(live);
  assert.equal(live.meter.resting?.[0]?.code, other);
  live.tally.recent = [...(live.tally.recent ?? []), other];
  standStill(live);
  assert.equal(live.phase, 'dead');
  const loss = bankFuryRun(loaded, live, true);
  assert.equal(loss.run?.tries, 1);
  const save = encodeSave(FURY_SAVE, loss);
  const resumed = decodeSave(FURY_SAVE, () => save).value.run;
  const again = createFury({ seed, retry: 'death', resume: live.checkpoint });
  const cold = createFury({ seed, resume: resumed });
  assert.deepEqual(again.checkpoint, cold.checkpoint);
  assert.equal(specialCharge(again), 0);
  for (const s of [again, cold]) {
    playFury(s, (state) => state.phase === 'wave');
    assert.deepEqual(s.meter.resting, [
      { code: first, ticks: 61 },
      { code: other, ticks: COMMAND_REST_TICKS },
    ]);
    assert.deepEqual(s.tally.recent, [first, other, first]);
    playButtons(s);
    assert.equal(s.meter.resting?.[0]?.ticks, 60);
    assert.equal(s.checkpoint.resting?.[0]?.ticks, 61);
  }
  assert.equal(holdsFuryCheckpoint(resumed, cold.checkpoint), true);
  assert.equal(
    holdsFuryCheckpoint(resumed, {
      ...cold.checkpoint,
      resting: cold.meter.resting,
    }),
    false,
  );
});

void test('a version fourteen loss migrates once with its forfeited kick intact and no invented commands', () => {
  const text = readFileSync(
    new URL('../fixtures/fury-save-v14.json', import.meta.url),
    'utf8',
  );
  const old = JSON.parse(text);
  const migrated = decodeSave(FURY_SAVE, () => text);
  assert.equal(migrated.from, 'migrated');
  assert.deepEqual(migrated.value, old.data);
  assert.equal(migrated.value.run?.tally.forfeitedAt, 998);
  const current = encodeSave(FURY_SAVE, migrated.value);
  assert.equal(JSON.parse(current).version, 20);
  assert.equal(decodeSave(FURY_SAVE, () => current).from, 'current');
  old.data.run.resting = [{ code: first, ticks: 44 }];
  old.data.run.tally.recent = [first, other];
  assert.deepEqual(
    decodeSave(FURY_SAVE, () => JSON.stringify(old)).value,
    migrated.value,
  );
});

function parsed(resting: unknown, recent: unknown) {
  const run = { seed, stop: 1, resting, tally: { bosses: 1, recent } };
  return parseFurySave(JSON.stringify({ run })).run;
}

void test('saved moves retain the last 49 valid keys in order with repeats and reject inherited names', () => {
  const codes = [
    other,
    ...Array(48).fill(first),
    other,
    'toString',
    '__proto__',
    null,
    [first],
  ];
  assert.deepEqual(parsed([], codes)?.tally.recent, [
    ...Array(48).fill(first),
    other,
  ]);
  assert.equal(parsed([], ['invalid'])?.tally.recent, undefined);
  assert.equal(parsed([], null)?.resting, undefined);
});

void test('saved command rests reject duplicate moves, unsafe or unordered ticks and unknown keys without losing progress', () => {
  const valid = { code: first, ticks: 10 };
  for (const invalid of [
    null,
    'other',
    { code: first, ticks: 11 },
    { code: 'toString', ticks: 100 },
    ...[0, 9, 10, 110.5, COMMAND_REST_TICKS + 1, '200'].map((ticks) => ({
      code: other,
      ticks,
    })),
  ]) {
    const entry = parsed([valid, invalid], [first]);
    assert.equal(entry?.resting, undefined);
    assert.equal(entry?.stop, 1);
    assert.deepEqual(entry?.tally.recent, [first]);
  }
  assert.deepEqual(parsed([{ code: first, ticks: 1 }], [])?.resting, [
    { code: first, ticks: 1 },
  ]);
});

void test('a move rests for one additional second per six levels after 140 and the save keeps only legal durations', () => {
  for (const [level, seconds] of [
    [20, 14],
    [129, 14],
    [145, 14],
    [146, 15],
    [151, 15],
    [152, 16],
    [199, 23],
    [200, 24],
    [350, 24],
  ] as const) {
    const stop = level - 1;
    const max = seconds * 120;
    assert.equal(commandRestTicks(stop), max);
    const save = (ticks: number) =>
      parseFurySave(
        JSON.stringify({
          run: { seed, stop, tally: {}, resting: [{ code: first, ticks }] },
        }),
      ).run;
    assert.deepEqual(save(max)?.resting, [{ code: first, ticks: max }]);
    assert.equal(save(max + 1)?.resting, undefined);
    assert.equal(save(COMMAND_REST_TICKS)?.resting?.[0]?.ticks, 1680);
  }
});
