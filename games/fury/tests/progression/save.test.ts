import assert from 'node:assert/strict';
import test from 'node:test';
import { parseFurySave } from '../../src/save/save';
import { standardRoute } from '../../src/sim/content/realms';
import { checkpointOf } from '../../src/sim/fresh';
import { FEATS } from '../../src/sim/gear/feats';
import { gradeId, stampId } from '../../src/sim/gear/tour';
import { createFury } from '../../src/sim/sim';
import { type GadgetId, perkLevel } from '../../src/sim/types/perk-ids';
import { stepOnce } from '../support/fury-bot';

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
