import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { decodeSave, encodeSave } from '../../../../packages/core/src/index';
import { FURY_SAVE, parseFurySave } from '../../src/save/save';

void test('a genuine version sixteen win migrates with its original price, partial Rage and no reconstructed streak', () => {
  const text = readFileSync(
    new URL('../fixtures/fury-save-v16.json', import.meta.url),
    'utf8',
  );
  const old = JSON.parse(text);
  const loaded = decodeSave(FURY_SAVE, () => text);
  assert.equal(loaded.from, 'migrated');
  assert.equal(loaded.version, 16);
  assert.deepEqual(loaded.value, old.data);
  const copy = encodeSave(FURY_SAVE, loaded.value);
  assert.equal(JSON.parse(copy).version, 20);
  assert.deepEqual(decodeSave(FURY_SAVE, () => copy).value, old.data);
  old.data.run.tally.combo = 12;
  old.data.run.tape = [-1, 1, 1];
  delete old.data.run.rage;
  old.data.run.rampage = { ticks: 241, stretch: 0, passenger: 'sheep' };
  const injected = decodeSave(FURY_SAVE, () => JSON.stringify(old)).value.run;
  assert.equal(injected?.tally.combo, 0);
  assert.equal(injected?.tape, undefined);
  assert.equal(injected?.rampage, undefined);
  assert.equal(injected?.tally.score, 28120);
});

function checkedArrival(meter: unknown, extra: object = {}) {
  const tally = {
    hits: 15,
    perfects: 13,
    combo: 8,
    bestCombo: 9,
    bosses: 1,
    kills: 16,
  };
  return parseFurySave(
    JSON.stringify({
      run: {
        seed: 11,
        stop: 1,
        tries: 0,
        tally,
        tape: [-1, 1],
        rampage: meter,
        ...extra,
      },
    }),
  ).run;
}

void test('a saved Rampage must have a clean crossing, valid rider and time left after the judges and trip', () => {
  const valid = { ticks: 329, stretch: 0, passenger: 'sheep' };
  assert.deepEqual(checkedArrival(valid)?.rampage, valid);
  for (const ticks of [0, -1, 0.5, 330, 9000, '200', null])
    assert.equal(checkedArrival({ ...valid, ticks })?.rampage, undefined);
  for (const passenger of [
    '__proto__',
    'constructor',
    'sun',
    'piggy',
    'invented',
    null,
  ])
    assert.equal(checkedArrival({ ...valid, passenger })?.rampage, undefined);
  for (const extra of [
    { stop: 0 },
    { tries: 1 },
    { tries: 0.2 },
    { rage: 1 },
    { rage: 0.2 },
  ])
    assert.equal(checkedArrival(valid, extra)?.rampage, undefined);
  assert.equal(checkedArrival({ ...valid, stretch: 1 })?.rampage, undefined);
  const perks = ['disco', 'honey'];
  const long = { ticks: 1289, stretch: 4 };
  assert.deepEqual(checkedArrival(long, { perks })?.rampage, long);
  for (const stretch of [-1, 1, 3, 4.5, 5])
    assert.equal(
      checkedArrival({ ...long, stretch }, { perks })?.rampage,
      undefined,
    );
  assert.equal(
    checkedArrival({ ...long, ticks: 1290 }, { perks })?.rampage,
    undefined,
  );
});

void test('corrupt combo or tape entries cannot buy an opening trick or pass a paid streak through a loss', () => {
  const tally = { hits: 10, perfects: 3, bestCombo: 9, bosses: 1 };
  for (const combo of [0, -1, 1.5, 10, 100, '8']) {
    const run = checkedArrival(null, { tally: { ...tally, combo } });
    assert.equal(run?.tally.combo, 0);
    assert.equal(run?.tape, undefined);
  }
  for (const tape of [
    [],
    [1, 0],
    ['1', -1],
    1,
    {},
    [1, -1, 1, -1, 1, -1, 1, -1, 1],
  ])
    assert.equal(checkedArrival(null, { tape })?.tape, undefined);
  for (const extra of [{ stop: 0 }, { tries: 1 }, { tries: 0.5 }]) {
    const run = checkedArrival(null, extra);
    assert.equal(run?.tally.combo, 0);
    assert.equal(run?.tape, undefined);
  }
});

void test('a v19 nine-second crossing keeps its passenger and Honey but fits the new maximum', () => {
  const text = readFileSync(
    new URL('../fixtures/fury-save-v19.json', import.meta.url),
    'utf8',
  );
  const old = JSON.parse(text);
  const loaded = decodeSave(FURY_SAVE, () => text);
  assert.equal(loaded.from, 'migrated');
  const run = loaded.value.run;
  assert.deepEqual(run?.rampage, {
    ticks: 449,
    stretch: 1,
    passenger: 'sheep',
  });
  assert.deepEqual(run?.tally, old.data.run.tally);
  assert.deepEqual(run?.clock, old.data.run.clock);
  const saved = encodeSave(FURY_SAVE, loaded.value);
  assert.equal(JSON.parse(saved).version, 20);
  assert.deepEqual(decodeSave(FURY_SAVE, () => saved).value, loaded.value);
});

void test('old crossings retain shorter runs and reject time beyond their original cap', () => {
  const old = JSON.parse(
    readFileSync(
      new URL('../fixtures/fury-save-v19.json', import.meta.url),
      'utf8',
    ),
  );
  for (const [version, ticks, perks, remaining] of [
    [17, 173, ['honey'], 173],
    [18, 569, ['honey'], 449],
    [19, 570, ['honey'], undefined],
    [19, 1109, ['honey', 'disco'], 929],
    [19, 1110, ['honey', 'disco'], undefined],
    [19, 20, ['disco'], undefined],
    [20, 569, ['honey'], undefined],
  ] as const) {
    const run = { ...old.data.run, perks, rampage: { ticks, stretch: 1 } };
    const saved = JSON.stringify({ version, data: { ...old.data, run } });
    const loaded = decodeSave(FURY_SAVE, () => saved);
    assert.equal(loaded.value.run?.rampage?.ticks, remaining);
  }
});
