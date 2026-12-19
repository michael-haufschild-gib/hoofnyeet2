import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { decodeSave, encodeSave } from '../../../../packages/core/src/index';
import { defaultFurySave, FURY_SAVE, parseFurySave } from '../../src/save/save';
import { standardRoute } from '../../src/sim/content/realms';
import { checkpointOf } from '../../src/sim/fresh';
import { FEATS } from '../../src/sim/gear/feats';
import { gradeId, stampId } from '../../src/sim/gear/tour';
import { createFury } from '../../src/sim/sim';
import { type GadgetId, perkLevel } from '../../src/sim/types/perk-ids';
import { bankFuryRun } from '../../src/progress';
import { standStill, stepOnce } from '../support/fury-bot';

void test('Continue and Again retain exactly the crew upgrade earned by playing through each hiring stop', () => {
  const hires: [number, GadgetId][] = [
    [9, 'fridge'],
    [15, 'sheepish'],
    [21, 'frog'],
    [27, 'coil'],
    [33, 'cod'],
  ];
  for (const [stop, hire] of hires) {
    for (const count of [0, 1, 2, 3]) {
      const resume = createFury({ seed: 1021 }).checkpoint;
      resume.stop = stop - 1;
      for (let n = 0; n < count; n++) resume.perks.push(hire);
      const s = createFury({ seed: 1021, resume });
      s.phase = 'travel';
      const run = checkpointOf(s, 'next');
      assert.equal(perkLevel(s.perks, hire), count);
      const saved = parseFurySave(JSON.stringify({ run }));
      const loaded = createFury({ seed: 1021, resume: saved.run });
      for (let tick = 0; tick < 216; tick++) stepOnce(s);
      assert.equal(s.stop, stop);
      assert.equal(perkLevel(s.perks, hire), Math.min(count + 1, 3));
      assert.deepEqual(loaded.checkpoint, s.checkpoint);
      const retry = createFury({ seed: 1021, resume: loaded.checkpoint });
      assert.deepEqual(retry.perks, s.perks);
    }
  }
});

void test('a complete rap sheet keeps all 24 stamps and all four grades even when earned after every named feat', () => {
  const route = standardRoute();
  assert.equal(new Set(route).size, 24);
  const feats: string[] = FEATS.map((f) => f.id);
  for (const id of route) {
    feats.push(stampId(id));
    for (const rank of ['C', 'B', 'A', 'S'] as const)
      feats.push(gradeId(id, rank));
  }
  assert.equal(new Set(feats).size, 120 + FEATS.length);
  assert.deepEqual(parseFurySave(JSON.stringify({ feats })).feats, feats);
});

void test('resuming keeps the order of earned perks and machine upgrades', () => {
  const perks = ['honk', 'magnet', 'long', 'honk', 'beans', 'honk'];
  const data = JSON.stringify({ run: { seed: 99, stop: 6, perks, tally: {} } });
  const resume = parseFurySave(data).run;
  assert.equal(resume?.stop, 6);
  const run = createFury({ seed: 99, resume });
  assert.deepEqual(run.perks, perks);
  assert.deepEqual(run.checkpoint.perks, perks);
});

void test('a malformed save grants only the machine levels and single perks the shop offers', () => {
  const perks = [
    'bogus',
    'honk',
    2,
    'long',
    'honk',
    'long',
    'honk',
    'honk',
    null,
  ];
  const data = JSON.stringify({ run: { perks, tally: {} } });
  assert.deepEqual(parseFurySave(data).run?.perks, [
    'honk',
    'long',
    'honk',
    'honk',
  ]);
});

void test('a version five win without a Rage bank keeps its stop and score in version six', () => {
  const old = readFileSync(
    new URL('../fixtures/fury-save-v5.json', import.meta.url),
    'utf8',
  );
  const loaded = decodeSave(FURY_SAVE, () => old);
  assert.equal(loaded.from, 'migrated');
  const current = encodeSave(FURY_SAVE, loaded.value);
  assert.equal(JSON.parse(current).version, 8);
  const resume = decodeSave(FURY_SAVE, () => current).value.run;
  assert.equal(resume?.stop, 1);
  assert.equal(resume?.tally.score, 28120);
  assert.equal(createFury({ seed: 11, resume }).meter.rage, 0);
});

void test('Continue and Again restore the exact Rage bank earned before the level started', () => {
  const s = createFury({ seed: 11 });
  s.meter.rage = 0.73125;
  const bank = checkpointOf(s, 'next');
  const save = encodeSave(FURY_SAVE, { ...defaultFurySave(), run: bank });
  const resumed = decodeSave(FURY_SAVE, () => save).value.run;
  const next = createFury({ seed: 11, resume: resumed });
  assert.equal(next.meter.rage, 0.73125);
  assert.deepEqual(next.checkpoint, bank);
  assert.equal(
    createFury({ seed: 11, resume: next.checkpoint }).meter.rage,
    0.73125,
  );
});

void test('invalid or unearned saved Rage never grants a free Rampage or loses the rest of a run', () => {
  const s = createFury({ seed: 11 });
  for (const rage of [-1, 0, 1, 77, '0.45', null]) {
    const resume = parseFurySave(
      JSON.stringify({ run: { ...checkpointOf(s, 'next'), rage } }),
    ).run;
    assert.equal(resume?.stop, 1);
    assert.equal(resume?.rage, undefined);
    assert.equal(createFury({ seed: 11, resume }).meter.rage, 0);
  }
});

void test('a version seven checkpoint retains its paid draw and partial Rage but cannot grant a full bar', () => {
  const old = readFileSync(
    new URL('../fixtures/fury-save-v7.json', import.meta.url),
    'utf8',
  );
  const migrated = decodeSave(FURY_SAVE, () => old);
  assert.equal(migrated.from, 'migrated');
  const save = migrated.value;
  const run = save.run;
  if (!run) assert.fail('Missing version seven checkpoint');
  assert.equal(run.tally.drawnSpecial, 'copter');
  assert.equal(run.rage, 0.2256000000000001);
  const bumped = encodeSave(FURY_SAVE, save);
  assert.equal(JSON.parse(bumped).version, 8);
  const loaded = decodeSave(FURY_SAVE, () => bumped);
  assert.deepEqual(loaded.value, save);
  run.rage = 1;
  const invalid = JSON.stringify({ version: 7, data: save });
  assert.equal(decodeSave(FURY_SAVE, () => invalid).value.run?.rage, undefined);
  const current = encodeSave(FURY_SAVE, save);
  const resume = decodeSave(FURY_SAVE, () => current).value.run;
  assert.equal(resume?.rage, 1);
  const fresh = createFury({ seed: run.seed, resume });
  assert.deepEqual(fresh.checkpoint, run);
  standStill(fresh);
  assert.equal(fresh.phase, 'dead');
  const retry = bankFuryRun(save, fresh, null, true);
  assert.equal(retry.run?.tries, 1);
  const again = createFury({ seed: run.seed, resume: retry.run });
  assert.equal(again.meter.rage, 1);
  assert.equal(again.meter.until, 0);
});
