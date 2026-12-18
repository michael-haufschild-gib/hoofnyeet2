import assert from 'node:assert/strict';
import test from 'node:test';
import { parseFurySave } from '../../src/save/save';
import { createFury } from '../../src/sim/sim';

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
