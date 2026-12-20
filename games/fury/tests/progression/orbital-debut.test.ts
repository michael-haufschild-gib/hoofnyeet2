import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { decodeSave, encodeSave } from '../../../../packages/core/src/index';
import { defaultFurySave, FURY_SAVE } from '../../src/save/save';
import { bankFuryRun, holdsFuryCheckpoint } from '../../src/progress';
import { nextSpecial, specialCharge } from '../../src/sim/combat/charge';
import { createFury } from '../../src/sim/sim';
import { checkpointOf } from '../../src/sim/fresh';
import { marchingSheep, playButtons } from '../combat/entrants';

function arrive(stop: number, uses: number, charge: number) {
  const s = createFury({ seed: 11 });
  s.stop = stop;
  const atHit = uses * 20;
  s.tally.hits = atHit + charge;
  if (uses) s.tally.lastSpecial = { uses, atHit };
  return createFury({ seed: 11, resume: checkpointOf(s) });
}

void test('level 20 gives both first-time and regular users the laser on the first fresh charge without replacing a banked move', () => {
  for (const uses of [0, 1, 26, 65, 88, 89, 97, 98, 99, 108, 124, 190]) {
    const before = arrive(18, uses, 0);
    for (let i = 0; i < 20; i++)
      assert.notEqual(nextSpecial(before, i), 'orbital');
    for (const charge of [0, 1, 5, 9, 10, 14, 15, 19, 20]) {
      const start = arrive(19, uses, charge);
      const slot = charge > 0 ? 1 : 0;
      assert.equal(specialCharge(start), Math.min(15, charge));
      if (slot) assert.equal(nextSpecial(start), nextSpecial(before));
      assert.equal(nextSpecial(start, slot), 'orbital');
      const draws = Array.from({ length: 100 }, (_, i) =>
        nextSpecial(start, slot + i),
      );
      for (let i = 1; i < draws.length; i++)
        assert.notEqual(draws[i], draws[i - 1]);
      assert.ok(draws.slice(2).includes('orbital'));
    }
  }
});

void test('a level 20 laser waits for fifteen hits, spends once and leaves the next move unchanged across a save', () => {
  const s = arrive(19, 0, 0);
  s.phase = 'wave';
  marchingSheep(s, 10, 1);
  playButtons(s, 'S');
  assert.equal(s.meter.special, undefined);
  s.tally.hits = 14;
  playButtons(s, 'S');
  assert.equal(s.meter.special, undefined);
  s.tally.hits = 15;
  marchingSheep(s, 0.9, 1);
  const forecast = Array.from({ length: 30 }, (_, i) => nextSpecial(s, i + 1));
  const events = playButtons(s, 'S', 'S', 'S');
  for (let tick = 0; tick < 330; tick++) events.push(...playButtons(s, 'S'));
  assert.deepEqual(
    events.flatMap((e) =>
      e.type === 'special' && e.stage === 'fire' ? [e.id] : [],
    ),
    ['orbital'],
  );
  assert.deepEqual(s.tally.lastSpecial, { atHit: 15, uses: 1 });
  const save = encodeSave(FURY_SAVE, {
    ...defaultFurySave(),
    run: checkpointOf(s, 'next'),
  });
  const next = createFury({
    seed: 11,
    resume: decodeSave(FURY_SAVE, () => save).value.run,
  });
  assert.equal(next.stop, 20);
  assert.notEqual(nextSpecial(next), 'orbital');
  assert.deepEqual(
    Array.from({ length: 30 }, (_, i) => nextSpecial(next, i)),
    forecast,
  );
  assert.equal(specialCharge(next), 0);
});

void test('a player waiting for level 21 can still use the laser earned on level 20 after a reload', () => {
  const s = arrive(19, 110, 0);
  s.tally.hits += 23;
  const save = encodeSave(FURY_SAVE, {
    ...defaultFurySave(),
    run: checkpointOf(s, 'next'),
  });
  const loaded = decodeSave(FURY_SAVE, () => save);
  const next = createFury({ seed: 11, resume: loaded.value.run });
  assert.equal(nextSpecial(next), 'orbital');
  assert.equal(specialCharge(next), 15);
  assert.equal(nextSpecial(next, 1), nextSpecial(s, 1));
  assert.notEqual(nextSpecial(next, 1), 'orbital');
});

void test('a v4 player with eleven paid lasers keeps the exact bank and gets the level 20 broadcast next', () => {
  const text = readFileSync(
    new URL('../fixtures/fury-save-v4.json', import.meta.url),
    'utf8',
  );
  const migrated = decodeSave(FURY_SAVE, () => text);
  assert.equal(migrated.from, 'migrated');
  const save = encodeSave(FURY_SAVE, migrated.value);
  const next = createFury({
    seed: 11,
    resume: decodeSave(FURY_SAVE, () => save).value.run,
  });
  assert.equal(next.stop, 19);
  assert.equal(nextSpecial(next), 'bovine');
  assert.equal(nextSpecial(next, 1), 'orbital');
  assert.notEqual(nextSpecial(next, 2), 'orbital');
  assert.equal(specialCharge(next), 15);
});

void test('upgrading a level 20 run saves the next stop and rejects a competing choice of laser slot', () => {
  for (const version of [3, 4]) {
    const text = readFileSync(
      new URL('../fixtures/fury-save-v' + version + '.json', import.meta.url),
      'utf8',
    );
    const save = decodeSave(FURY_SAVE, () => text).value;
    const resume = save.run;
    if (!resume) assert.fail('Missing level 20');
    const s = createFury({ seed: resume.seed, resume });
    assert.equal(holdsFuryCheckpoint(resume, s.checkpoint), true);
    assert.equal(bankFuryRun(save, s, null, false).run?.stop, 20);
    const other = { ...resume, tally: { ...resume.tally, orbitalAt: 0 } };
    assert.equal(holdsFuryCheckpoint(other, s.checkpoint), false);
  }
});

void test('an early v4 laser already on the pad plays once, then waits until level 20 for the new broadcast', () => {
  for (const charge of [1, 5]) {
    const data = {
      run: {
        seed: 11,
        stop: 18,
        tally: { hits: 540 + charge, lastSpecial: { uses: 108, atHit: 540 } },
      },
    };
    const raw = JSON.stringify({ version: 4, data });
    const migrated = decodeSave(FURY_SAVE, () => raw);
    const saved = encodeSave(FURY_SAVE, migrated.value);
    const s = createFury({
      seed: 11,
      resume: decodeSave(FURY_SAVE, () => saved).value.run,
    });
    assert.equal(nextSpecial(s), 'orbital');
    const expected = Array.from({ length: 90 }, (_, i) =>
      nextSpecial(s, i + 1),
    );
    assert.equal(expected.includes('orbital'), false);
    assert.equal(new Set(expected).size, 9);
    assert.equal(specialCharge(s), Math.min(10, charge * 4));
    s.phase = 'wave';
    s.tally.hits += 10 - Math.min(10, charge * 4);
    marchingSheep(s, 0.9, 1);
    playButtons(s, 'S');
    for (let i = 0; i < 320; i++) playButtons(s);
    assert.equal(s.tally.lastSpecial?.uses, 109);
    assert.deepEqual(
      Array.from({ length: 90 }, (_, i) => nextSpecial(s, i)),
      expected,
    );
    const next = createFury({ seed: 11, resume: checkpointOf(s, 'next') });
    assert.equal(nextSpecial(next), 'orbital');
    assert.notEqual(nextSpecial(next, 1), 'orbital');
  }
});

void test('an early v4 laser lost on death cannot reappear from a pre-twentieth-level save or block its real debut', () => {
  const data = {
    run: {
      seed: 11,
      stop: 18,
      tally: { hits: 545, lastSpecial: { uses: 108, atHit: 540 } },
    },
  };
  const entry = decodeSave(FURY_SAVE, () =>
    JSON.stringify({ version: 4, data }),
  ).value.run;
  if (!entry) assert.fail('Missing legacy laser');
  const lost = { ...entry, tries: 1, tally: { ...entry.tally, deaths: 1 } };
  const retry = createFury({ seed: 11, resume: lost, retry: 'death' });
  assert.equal(specialCharge(retry), 0);
  assert.equal(retry.tally.orbitalAt, undefined);
  assert.notEqual(nextSpecial(retry), 'orbital');
  const crossing = createFury({
    seed: 11,
    resume: checkpointOf(retry, 'next'),
  });
  assert.equal(crossing.tally.orbitalAt, 108);
  assert.equal(nextSpecial(crossing), 'orbital');
});

void test('a saved loss with the prior bank resolves identically to Again before the conflict check', () => {
  const opening = arrive(19, 3, 7);
  const run = {
    ...opening.checkpoint,
    tries: 1,
    rage: 0.6,
    tally: { ...opening.tally, deaths: 1 },
  };
  const encoded = encodeSave(FURY_SAVE, { ...defaultFurySave(), run });
  const saved = decodeSave(FURY_SAVE, () => encoded).value.run;
  const retry = createFury({ seed: run.seed, resume: run, retry: 'death' });
  assert.equal(holdsFuryCheckpoint(saved, retry.checkpoint), true);
  assert.equal(saved?.rage, undefined);
  assert.equal(saved?.tally.forfeitedAt, 67);
  assert.equal(specialCharge(retry), 0);
});
