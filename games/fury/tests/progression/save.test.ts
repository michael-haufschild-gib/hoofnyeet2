import assert from 'node:assert/strict';
import test from 'node:test';
import { parseFurySave } from '../../src/save/save';
import { standardRoute } from '../../src/sim/content/realms';
import { FEATS } from '../../src/sim/gear/feats';
import { gradeId, stampId } from '../../src/sim/gear/tour';
import { createFury } from '../../src/sim/sim';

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
