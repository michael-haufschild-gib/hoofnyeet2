import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { decodeSave, encodeSave } from '../../../../packages/core/src/index';
import {
  defaultFurySave,
  FURY_SAVE,
  type FurySave,
  parseFurySave,
} from '../../src/save/save';
import { standardRoute } from '../../src/sim/content/realms';
import { checkpointOf } from '../../src/sim/fresh';
import { FEATS } from '../../src/sim/gear/feats';
import { gradeId, stampId } from '../../src/sim/gear/tour';
import { nextSpecial, specialCharge } from '../../src/sim/combat/charge';
import { stokeMeter } from '../../src/sim/combat/slay';
import { autoInSight, unleash } from '../../src/sim/combat/supers';
import { playButtons } from '../combat/entrants';
import { choosePerk, createFury } from '../../src/sim/sim';
import { type GadgetId, perkLevel } from '../../src/sim/types/perk-ids';
import type { FuryState } from '../../src/sim/types/types';
import { bankFuryRun } from '../../src/progress';
import { playFury, standStill, stepOnce } from '../support/fury-bot';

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

void test('Fury recognizes an unusable campaign before a tolerant migration can turn it into a new game', () => {
  for (const version of [1, FURY_SAVE.version - 1, FURY_SAVE.version]) {
    for (const data of [null, [], true, 34, 'game']) {
      const stored = JSON.stringify({ version, data });
      const opened = decodeSave(FURY_SAVE, () => stored);
      assert.equal(opened.from, 'fresh');
      assert.equal(opened.why, 'corrupt');
    }
    const repaired = decodeSave(FURY_SAVE, () =>
      JSON.stringify({ version, data: { best: 412, music: 'wrong' } }),
    );
    assert.equal(repaired.value.best, 412);
    assert.equal(repaired.value.music, true);
  }
  const future = decodeSave(FURY_SAVE, () =>
    JSON.stringify({ version: FURY_SAVE.version + 1, data: null }),
  );
  assert.equal(future.from, 'fresh');
  assert.equal(future.why, 'newer');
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
  assert.equal(JSON.parse(current).version, 20);
  const resume = decodeSave(FURY_SAVE, () => current).value.run;
  assert.equal(resume?.stop, 1);
  assert.equal(resume?.tally.score, 28120);
  assert.equal(createFury({ seed: 11, resume }).meter.rage, 0);
});

void test('Continue and a restart from pause restore the exact Rage bank earned before the level started', () => {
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

function retryAfterLoss(save: FurySave, fresh: FuryState) {
  standStill(fresh);
  assert.equal(fresh.phase, 'dead');
  const retry = bankFuryRun(save, fresh, true);
  assert.equal(retry.run?.tries, 1);
  return createFury({ seed: fresh.seed, resume: retry.run });
}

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
  assert.equal(JSON.parse(bumped).version, 20);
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
  const again = retryAfterLoss(save, fresh);
  assert.equal(again.meter.rage, 0);
  assert.equal(again.checkpoint.rage, undefined);
  assert.equal(again.meter.until, 0);
});

void test('a version eight knockout keeps its Rage, next move and Head Start without inventing a loaded AUTO', () => {
  const old = readFileSync(
    new URL('../fixtures/fury-save-v8.json', import.meta.url),
    'utf8',
  );
  const loaded = decodeSave(FURY_SAVE, () => old);
  assert.equal(loaded.from, 'migrated');
  const run = loaded.value.run;
  if (!run) assert.fail('Missing version eight checkpoint');
  const opening = createFury({ seed: run.seed, resume: run });
  assert.equal(opening.stop, 11);
  assert.equal(opening.tally.score, 1943310);
  assert.equal(opening.meter.rage, 1);
  assert.equal(nextSpecial(opening), 'trojan');
  assert.equal(opening.meter.meter, 0.5);
  assert.equal(opening.meter.armed, false);
  assert.deepEqual(opening.checkpoint, run);
  const next = encodeSave(FURY_SAVE, loaded.value);
  assert.equal(JSON.parse(next).version, 20);
  assert.deepEqual(decodeSave(FURY_SAVE, () => next).value, loaded.value);
  run.auto = { weapon: 'chipper', copy: false };
  const invalid = JSON.stringify({ version: 8, data: loaded.value });
  assert.equal(decodeSave(FURY_SAVE, () => invalid).value.run?.auto, undefined);
});

function crossWithAuto(
  charge: number,
  pick: 'rocket' | 'carbon',
  copy = false,
) {
  const seed = 621;
  const resume = createFury({ seed }).checkpoint;
  resume.stop = 18;
  resume.tally.bosses = 18;
  resume.tally.hits = 10;
  resume.tally.drawnSpecial = 'dung';
  if (copy) resume.perks.push('carbon');
  const s = createFury({ seed, resume });
  const before = { ...defaultFurySave(), run: s.checkpoint };
  s.tally.bosses++;
  stokeMeter(s, charge);
  if (copy) unleash(s, -1);
  s.phase = 'clear';
  while (s.phase === 'clear') stepOnce(s);
  s.offer = [pick];
  choosePerk(s, 0);
  const banked = bankFuryRun(before, s, false);
  const text = encodeSave(FURY_SAVE, banked);
  const save = decodeSave(FURY_SAVE, () => text).value;
  while (s.phase === 'travel') stepOnce(s);
  const fresh = createFury({ seed, resume: save.run });
  assert.equal(s.stop, 19);
  assert.deepEqual(s.checkpoint, save.run);
  assert.deepEqual(fresh.checkpoint, s.checkpoint);
  assert.equal(specialCharge(fresh), 15);
  assert.equal(nextSpecial(fresh), 'dung');
  assert.equal(nextSpecial(fresh, 1), 'orbital');
  return { s, save, fresh };
}

void test('Head Start raises only a smaller AUTO charge at a crossing and a charged Continue keeps the new opener', () => {
  for (const charge of [0.25, 0.8125]) {
    const { s, fresh } = crossWithAuto(charge, 'rocket');
    assert.equal(fresh.meter.meter, Math.max(charge, 0.5));
    assert.equal(fresh.meter.meter, s.meter.meter);
    assert.equal(fresh.meter.armed, false);
    assert.equal(fresh.meter.weapon, 'boot');
  }
});

function fireOpeningChipper(fresh: FuryState) {
  playFury(
    fresh,
    (state) => state.phase === 'wave' && autoInSight(state, -1),
    6,
  );
  const shot = playButtons(fresh, 'L');
  assert.equal(shot.find((e) => e.type === 'super')?.weapon, 'chipper');
}

void test('an armed AUTO keeps its weapon and a newly purchased Photocopier gives that shot one reload', () => {
  const { fresh, s } = crossWithAuto(1, 'carbon');
  assert.equal(fresh.meter.armed, true);
  assert.equal(fresh.meter.weapon, 'chipper');
  assert.equal(fresh.meter.weapon, s.meter.weapon);
  assert.equal(fresh.meter.copy, false);
  fireOpeningChipper(fresh);
  for (let i = 0; i < 176; i++) stepOnce(fresh);
  assert.equal(fresh.meter.copy, true);
  assert.equal(fresh.meter.armed, true);
});

void test('a free AUTO copy cannot copy itself and Again restores the original copy after spending it', () => {
  const { s, save, fresh } = crossWithAuto(1, 'rocket', true);
  assert.equal(s.meter.copy, true);
  assert.equal(fresh.meter.copy, true);
  assert.equal(fresh.meter.copyAt, 0);
  assert.equal(fresh.meter.meter, 1);
  fireOpeningChipper(fresh);
  assert.equal(fresh.meter.copyAt, 0);
  assert.equal(fresh.meter.weapon, 'nuke');
  const again = retryAfterLoss(save, fresh);
  assert.equal(again.meter.weapon, 'chipper');
  assert.equal(again.meter.copy, true);
  assert.equal(again.meter.armed, true);
  assert.equal(again.tally.score, s.tally.score);
  assert.equal(nextSpecial(again), 'orbital');
  assert.equal(specialCharge(again), 0);
});

void test('malformed AUTO banks cannot grant locked weapons, extra copies or a charge before the first win', () => {
  const saved = (auto: unknown, stop = 1) =>
    parseFurySave(
      JSON.stringify({ run: { stop, tally: { bosses: stop }, auto } }),
    ).run;
  const round = { weapon: 'chipper', copy: false };
  assert.deepEqual(saved(round)?.auto, round);
  assert.equal(saved(round, 0)?.auto, undefined);
  for (const auto of [
    -1,
    0,
    1,
    3,
    '0.7',
    null,
    { weapon: 'chipper' },
    { weapon: 'vortex', copy: false },
    { weapon: 'orbital', copy: false },
    { weapon: 'chipper', copy: 1 },
    { weapon: 'chipper', copy: true },
  ]) {
    const run = saved(auto);
    assert.equal(run?.stop, 1);
    assert.equal(run?.auto, undefined);
  }
});
