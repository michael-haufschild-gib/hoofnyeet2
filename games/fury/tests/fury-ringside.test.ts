import assert from 'node:assert/strict';
import test from 'node:test';
import { gibletsAt, ringsideAt } from '../src/content/ringside';
import { lastWords, vigil } from '../src/content/quips';
import { mutatorDef } from '../src/sim/gear/mutators';

void test('physical organ rain starts on level four with the next downpour on level fifteen', () => {
  const wet = Array.from({ length: 50 }, (_, index) => index)
    .filter(gibletsAt)
    .map((stop) => stop + 1);
  assert.deepEqual(wet, [4, 15, 22, 29, 36, 43, 50]);
});

void test('each campaign stop has three different short lines with its own punchline', () => {
  const endings = new Set<string>();
  for (let stop = 0; stop < 36; stop += 1) {
    const lines = ringsideAt(stop);
    assert.equal(new Set(lines).size, 3);
    for (const line of lines) assert.ok(line.length <= 22, line);
    endings.add(lines[2]);
  }
  assert.equal(endings.size, 36);
});

void test('the mob remembers who laid the Sun from the funeral until the first overtime shift', () => {
  assert.equal(ringsideAt(12)[0], 'OPEN CASKET.');
  assert.equal(ringsideAt(24)[0], 'IT WAS BRENDA.');
  assert.equal(ringsideAt(36)[1], 'SAME OLD ARSE.');
  assert.deepEqual(ringsideAt(40), ringsideAt(36));
});

void test('the old dark modifier warns of camouflaged attackers on the field', () => {
  assert.deepEqual(mutatorDef('dark'), {
    id: 'dark',
    name: 'SHADY BASTARDS',
    blurb: 'SOME OF THEM FADE ON THE WAY IN',
  });
});

void test('the reaper and the dying have a line for every roll, and every line can come up', () => {
  const rolls = Array.from({ length: 200 }, (_, index) => index / 200);
  const vigils = new Set(rolls.map(vigil));
  const words = new Set(rolls.map(lastWords));
  assert.equal(vigils.size, 5);
  assert.equal(words.size, 12);
  for (const line of [...vigils, ...words]) {
    assert.equal(line, line.toUpperCase());
    assert.ok(line.length >= 4 && line.length <= 26);
  }
});
