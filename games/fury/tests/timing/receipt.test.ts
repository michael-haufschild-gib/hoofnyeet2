import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { decodeSave, encodeSave } from '../../../../packages/core/src/index';
import { bankFuryRun, holdsFuryCheckpoint } from '../../src/progress';
import { defaultFurySave, FURY_SAVE } from '../../src/save/save';
import { createFury } from '../../src/sim/sim';
import { playFury, standStill, stepOnce } from '../support/fury-bot';

const seed = 11;
const old = readFileSync(
  new URL('../fixtures/fury-save-v17.json', import.meta.url),
  'utf8',
);

void test('two losses and a third attempt bank every fight and Again countdown once before level two', () => {
  const first = createFury({ seed });
  standStill(first);
  const one = bankFuryRun(defaultFurySave(), first, null, true);
  const at = first.step;
  assert.deepEqual(one.run?.clock, {
    runTicks: at,
    levelTicks: at,
    partial: false,
  });
  const again = createFury({ seed, resume: first.checkpoint, retry: 'death' });
  assert.deepEqual(again.checkpoint, one.run);
  standStill(again);
  const two = bankFuryRun(one, again, null, true);
  const total = at + again.step;
  assert.equal(again.step, first.step + 360);
  assert.deepEqual(two.run?.clock, {
    runTicks: total,
    levelTicks: total,
    partial: false,
  });
  assert.equal(two.run?.tries, 2);
  assert.equal(bankFuryRun(two, again, null, true), two);
  const saved = decodeSave(FURY_SAVE, () => encodeSave(FURY_SAVE, two));
  const won = createFury({ seed, resume: saved.value.run, retry: 'death' });
  playFury(won, (s) => s.phase === 'clear');
  const clear = total + won.step;
  playFury(won, (s) => s.phase === 'travel');
  const next = bankFuryRun(two, won, null, false);
  assert.deepEqual(next.run?.clock, {
    runTicks: clear,
    levelTicks: 0,
    partial: false,
  });
  playFury(won, (s) => s.stop === 1);
  assert.deepEqual(won.checkpoint, next.run);
  const opened = won.step;
  standStill(won);
  const lost = bankFuryRun(next, won, null, true);
  const levelTicks = won.step - opened;
  assert.deepEqual(lost.run?.clock, {
    runTicks: clear + levelTicks,
    levelTicks,
    partial: false,
  });
  assert.equal(lost.run?.tries, 1);
  assert.equal(lost.run?.tally.deaths, 3);
});

void test('version seventeen restores the real score and marks all future totals as partial even through a clear', () => {
  const migrated = decodeSave(FURY_SAVE, () => old);
  assert.equal(migrated.from, 'migrated');
  assert.equal(migrated.version, 17);
  assert.deepEqual(migrated.value, JSON.parse(old).data);
  const s = createFury({ seed, resume: migrated.value.run });
  assert.equal(s.tally.score, 28120);
  assert.equal(s.goTick, undefined);
  playFury(s, (state) => state.phase === 'clear');
  const runTicks = s.step;
  playFury(s, (state) => state.phase === 'travel');
  const won = bankFuryRun(migrated.value, s, null, false);
  const text = encodeSave(FURY_SAVE, won);
  assert.equal(JSON.parse(text).version, 20);
  const resumed = decodeSave(FURY_SAVE, () => text).value;
  assert.deepEqual(resumed.run?.clock, {
    runTicks,
    levelTicks: 0,
    partial: true,
  });
  const after = createFury({ seed, resume: resumed.run });
  standStill(after);
  assert.deepEqual(after.checkpoint.clock, {
    runTicks: runTicks + after.step,
    levelTicks: after.step,
    partial: true,
  });
});

void test('forged, negative, fractional and impossible clock pairs disappear without discarding an earned campaign', () => {
  const run = JSON.parse(old).data.run;
  const clock = { runTicks: 12001, levelTicks: 703, partial: true };
  const read = (stamp: unknown) =>
    FURY_SAVE.parse({ run: { ...run, clock: stamp } }).run;
  assert.deepEqual(read(clock)?.clock, clock);
  const v17 = JSON.stringify({ version: 17, data: { run: { ...run, clock } } });
  assert.equal(decodeSave(FURY_SAVE, () => v17).value.run?.clock, undefined);
  for (const invalid of [
    null,
    '120',
    39,
    {},
    { ...clock, runTicks: -1 },
    { ...clock, runTicks: 700 },
    { ...clock, levelTicks: -12 },
    { ...clock, runTicks: Number.MAX_SAFE_INTEGER + 1 },
    { ...clock, runTicks: 12001.1 },
    { ...clock, levelTicks: 1.9 },
    { ...clock, partial: 1 },
    { ...clock, partial: undefined },
  ]) {
    assert.deepEqual(read(invalid), run);
  }
});

void test('a second tab with the same loot and a different elapsed total cannot be charged for this death', () => {
  const s = createFury({ seed });
  standStill(s);
  const stored = bankFuryRun(defaultFurySave(), s, null, true);
  const again = createFury({ seed, resume: stored.run });
  const other = structuredClone(stored);
  if (!other.run?.clock) assert.fail('missing first clock');
  other.run.clock = {
    ...other.run.clock,
    runTicks: s.step + 1,
    levelTicks: s.step + 1,
  };
  assert.equal(holdsFuryCheckpoint(other.run, again.checkpoint), false);
  stepOnce(again);
  standStill(again);
  assert.equal(bankFuryRun(other, again, null, true), other);
});
