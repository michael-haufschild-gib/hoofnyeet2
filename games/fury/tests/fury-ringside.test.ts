import assert from 'node:assert/strict';
import test from 'node:test';
import { gibletsAt, overtimeStory, ringsideAt } from '../src/content/ringside';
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
  for (let stop = 0; stop < 132; stop += 1) {
    const lines = ringsideAt(stop);
    assert.equal(new Set(lines).size, 3);
    for (const line of lines) assert.ok(line.length <= 22, line);
    endings.add(lines[2]);
  }
  assert.equal(endings.size, 132);
});

void test('the mob remembers who laid the Sun from the funeral until the first overtime shift', () => {
  assert.equal(ringsideAt(12)[0], 'OPEN CASKET.');
  assert.equal(ringsideAt(24)[0], 'IT WAS BRENDA.');
  assert.equal(ringsideAt(36)[1], 'SAME OLD ARSE.');
  assert.equal(ringsideAt(40)[2], 'YOU LEFT THE LID OFF.');
});

void test('the Postmaster delivers the Sun on level 100 and the auction loops into a new funeral on level 133', () => {
  assert.equal(overtimeStory(35), undefined);
  const chapter = Array.from({ length: 8 }, (_, n) =>
    overtimeStory(36 + n * 12),
  );
  assert.equal(new Set(chapter.map((arc) => arc?.opening)).size, 8);
  assert.equal(new Set(chapter.map((arc) => arc?.notice)).size, 8);
  assert.equal(overtimeStory(98)?.notice, 'THE SUN HAS HIRED A NOTARY');
  assert.deepEqual(ringsideAt(99), [
    'SPECIAL DELIVERY.',
    'SIGN RIGHT HERE.',
    'WITH YOUR ARSE.',
  ]);
  assert.deepEqual(ringsideAt(100), [
    'GOT THE DEED?',
    'FIRST DAY AS GOD.',
    'WHERE’S THE SWITCH?',
  ]);
  assert.equal(ringsideAt(131)[2], 'AT FUCKING DAWN.');
  assert.deepEqual(ringsideAt(132), ringsideAt(36));
});

void test('the gallery warns about the deed before delivery and heckles the second visit as a repossession', () => {
  assert.deepEqual(ringsideAt(98), [
    'DEED TO THE SUN.',
    'MIND THE CLAW.',
    'SIGN WITH WHAT’S LEFT.',
  ]);
  assert.deepEqual(ringsideAt(194), [
    'REPO CLAW’S HERE.',
    'WHAT’S IT AFTER?',
    'THE BLOODY DAYLIGHT.',
  ]);
  assert.deepEqual(ringsideAt(195), [
    'RETURN TO SENDER.',
    'WHERE’S HIS ADDRESS?',
    'TRY HIS FOREHEAD.',
  ]);
  assert.deepEqual(ringsideAt(196), [
    'CAN’T AFFORD THE SUN?',
    'RENT THE MOON.',
    'SAME BLOODY LANDLORD.',
  ]);
  for (const level of [99, 100, 101, 195, 196, 197]) {
    for (const line of ringsideAt(level - 1)) {
      assert.ok(line.length <= 22, line);
      assert.doesNotMatch(line, /YOU (WON|OWN)/);
    }
  }
  assert.deepEqual(ringsideAt(193), ringsideAt(97));
  assert.deepEqual(ringsideAt(197), ringsideAt(101));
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
