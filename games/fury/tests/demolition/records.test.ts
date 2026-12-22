import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { decodeSave, encodeSave } from '../../../../packages/core/src/index';
import { openStore } from '../../../../packages/platform/src/index';
import { FakeKv, FakeLifecycle } from '../../../../packages/testkit/src/index';
import {
  bankFuryRun,
  demolitionBest,
  furyOutcome,
  recoverFurySave,
} from '../../src/progress';
import { FURY_SAVE, type FurySave } from '../../src/save/save';
import { DEMOLITION_GO } from '../../src/sim/demolition';
import { createFury } from '../../src/sim/sim';
import { RULES, STEP } from '../../src/sim/tuning';
import { playButtons } from '../combat/entrants';
import { bossBout } from '../combat/late-cast';
import { playFury, standStill, stepOnce } from '../support/fury-bot';

const old = readFileSync(
  new URL('../fixtures/fury-save-v12.json', import.meta.url),
  'utf8',
);

void test('a version twelve crossing retains the complete checkpoint, score and receipts without accepting a demolition record', () => {
  const saved = decodeSave(FURY_SAVE, () => old);
  assert.equal(saved.from, 'migrated');
  assert.equal(saved.version, 12);
  assert.deepEqual(saved.value, JSON.parse(old).data);
  assert.equal(saved.value.demolition, undefined);
  const resume = saved.value.run;
  if (!resume) throw new Error('missing second win');
  assert.deepEqual(
    createFury({ seed: resume.seed, resume }).checkpoint,
    resume,
  );
  const next = encodeSave(FURY_SAVE, saved.value);
  assert.equal(JSON.parse(next).version, 20);
  assert.deepEqual(decodeSave(FURY_SAVE, () => next).value, saved.value);
  const prior = JSON.stringify({
    version: 12,
    data: {
      ...saved.value,
      demolition: [{ target: 'trabant', lap: 0, rules: RULES, ticks: 227 }],
    },
  });
  assert.deepEqual(decodeSave(FURY_SAVE, () => prior).value, saved.value);
});

void test('a load discards invalid times, keeps the fastest duplicate and separates past rules and rebuilt props', () => {
  const first = { target: 'trabant', lap: 0, rules: RULES, ticks: 316 };
  const oldRules = { ...first, rules: RULES - 1, ticks: 180 };
  const rebuild = { ...first, lap: 1, ticks: 625 };
  const data = {
    demolition: [
      { ...first, ticks: 450 },
      first,
      { ...first, ticks: 900 },
      oldRules,
      rebuild,
      null,
      [],
      false,
      { ...first, target: 'missing' },
      { ...first, lap: -1 },
      { ...first, lap: 1.5 },
      { ...first, rules: 0 },
      { ...first, rules: 1.2 },
      { ...first, ticks: 0 },
      { ...first, ticks: -1 },
      { ...first, ticks: 15.5 },
      { ...first, ticks: '18' },
      { ...first, ticks: 1e25 },
    ],
  };
  const save = FURY_SAVE.parse(data);
  assert.deepEqual(save.demolition, [first, oldRules, rebuild]);
  assert.equal(FURY_SAVE.parse({ demolition: 'forged' }).demolition, undefined);
  assert.equal(FURY_SAVE.parse({ demolition: [] }).demolition, undefined);
});

function afterBonus(save: FurySave, ticks: number) {
  const { run } = save;
  if (!run?.clock) assert.fail('missing paid crossing');
  const clock = { ...run.clock, runTicks: run.clock.runTicks + ticks };
  const { pending, ...next } = run;
  assert.equal(pending, 'demolition');
  return { ...save, run: { ...next, clock } };
}

function crossing() {
  const { s } = bossBout(14);
  const before = {
    ...decodeSave(FURY_SAVE, () => old).value,
    run: s.checkpoint,
  };
  playFury(s, (now) => now.phase === 'travel', 45);
  const won = bankFuryRun(before, s, false);
  const travel = [];
  for (let t = 0; t < 216; t++) travel.push(...stepOnce(s));
  const round = s.demolition;
  if (!round) throw new Error('missing first demolition');
  for (let t = 1; t < DEMOLITION_GO; t++) stepOnce(s);
  assert.equal(round.ticks, 0);
  return { s, won, round, travel, before };
}

function finish(delay = 0) {
  const entered = crossing();
  const { s } = entered;
  const kicks = [];
  for (let t = 0; t < delay; t++) stepOnce(s);
  for (let i = 0; i < 72; i++) {
    if (kicks.length) for (let t = 1; t < 15; t++) stepOnce(s);
    kicks.push(...playButtons(s, Math.floor(i / 18) % 2 === 0 ? 'L' : 'R'));
  }
  assert.equal(entered.round.ticks, delay + 1066);
  assert.equal(entered.round.damage, 144);
  return { ...entered, kicks };
}

void test('the final hoof adds one time without advancing level sixteen or paying an extra win, even on a tie', () => {
  const { s, won, round } = finish();
  const first = bankFuryRun(won, s, false);
  const record = { target: round.target, lap: 0, rules: RULES, ticks: 1066 };
  assert.deepEqual(first, { ...afterBonus(won, 1066), demolition: [record] });
  assert.equal(bankFuryRun(first, s, false), first);
  assert.equal(bankFuryRun(first, finish(30).s, false), first);
  const stale = { ...won, run: null };
  assert.equal(bankFuryRun(stale, s, false), stale);
  assert.deepEqual(
    decodeSave(FURY_SAVE, () => encodeSave(FURY_SAVE, first)).value,
    first,
  );
  const resumed = createFury({ seed: s.seed, resume: first.run });
  assert.equal(resumed.stop, 15);
  assert.equal(resumed.phase, 'intro');
  assert.equal(resumed.demolition, undefined);
  standStill(resumed);
  const lost = bankFuryRun(first, resumed, true);
  assert.equal(lost.run?.tries, 1);
  assert.equal(lost.demolition, first.demolition);
  const again = createFury({ seed: s.seed, resume: lost.run, retry: 'death' });
  assert.equal(again.phase, 'intro');
  assert.equal(again.stop, 15);
  assert.equal(again.demolition, undefined);
});

void test('an unfinished prop banks nothing and a timeout banks only the campaign time once', () => {
  const { s, won } = crossing();
  playButtons(s, 'L');
  assert.equal(bankFuryRun(won, s, false), won);
  for (let i = 1; i < 5400; i++) stepOnce(s);
  assert.equal(s.demolition?.ticks, 5400);
  const paid = bankFuryRun(won, s, false);
  assert.deepEqual(paid, afterBonus(won, 5400));
  assert.equal(bankFuryRun(paid, s, false), paid);
});

void test('a full disk keeps the faster finish after a peer advances the checkpoint and a later successful write', () => {
  const { s, won, round } = finish();
  const key = FURY_SAVE.key;
  const kv = new FakeKv({ [key]: encodeSave(FURY_SAVE, won) });
  const store = openStore(FURY_SAVE, kv, new FakeLifecycle());
  try {
    kv.writes = 'quota';
    assert.equal(
      store.commit((save) => bankFuryRun(save, s, false), recoverFurySave),
      'quota',
    );
    const held = store.read();
    const time = { target: round.target, lap: 0, rules: RULES, ticks: 1066 };
    assert.deepEqual(held, { ...afterBonus(won, 1066), demolition: [time] });
    assert.deepEqual(decodeSave(FURY_SAVE, (k) => kv.get(k)).value, won);
    const peer = {
      ...decodeSave(FURY_SAVE, () => old).value,
      music: false,
      demolition: [
        { ...time, ticks: 1156 },
        { ...time, lap: 1, ticks: 671 },
      ],
    };
    kv.external(key, encodeSave(FURY_SAVE, peer));
    const combined = {
      ...peer,
      demolition: [time, { ...time, lap: 1, ticks: 671 }],
    };
    assert.deepEqual(store.read(), combined);
    const other = { ...peer, demolition: [{ ...time, ticks: 1050 }] };
    assert.equal(recoverFurySave(won, held, other), other);
    kv.writes = 'ok';
    assert.equal(
      store.commit((save) => ({ ...save, effects: false }), recoverFurySave),
      'ok',
    );
    assert.deepEqual(decodeSave(FURY_SAVE, (k) => kv.get(k)).value, {
      ...combined,
      effects: false,
    });
  } finally {
    store.close();
  }
});

void test('a faster wreck replaces only the matching prop, rebuild and rules and retains the legacy Daily score', () => {
  const { s, round, won } = finish();
  const daily = { day: '2026-12-20', score: 73000 };
  const prior = { target: round.target, lap: 0, rules: RULES - 1, ticks: 226 };
  const before = { ...won, daily, demolition: [prior] };
  assert.equal(demolitionBest(before, round), null);
  const slower = bankFuryRun(before, finish(60).s, false);
  assert.equal(demolitionBest(slower, round), 1126);
  assert.equal(demolitionBest(slower, { target: 'trabant', lap: 1 }), null);
  assert.equal(demolitionBest(slower, { target: 'challenger', lap: 0 }), null);
  const faster = bankFuryRun({ ...slower, run: won.run }, s, false);
  assert.deepEqual(faster, {
    ...afterBonus(before, 1066),
    demolition: [prior, { ...prior, ticks: 1066, rules: RULES }],
  });
  const reloaded = decodeSave(FURY_SAVE, () =>
    encodeSave(FURY_SAVE, faster),
  ).value;
  assert.deepEqual(reloaded.demolition, [
    prior,
    { ...prior, ticks: 1066, rules: RULES },
  ]);
  assert.equal(demolitionBest(reloaded, round), 1066);
  assert.deepEqual(reloaded.daily, daily);
  assert.equal(demolitionBest(faster, round), 1066);
  assert.equal(demolitionBest(slower, round), 1126);
  const replay = bankFuryRun({ ...faster, run: won.run }, finish(30).s, false);
  assert.deepEqual(replay, {
    ...afterBonus(before, 1096),
    demolition: faster.demolition,
  });
});

void test('only the last strike asks the host to bank a time while travel and death keep their existing settlement', () => {
  const { s, kicks, travel } = finish();
  assert.deepEqual(travel.map(furyOutcome).filter(Boolean), ['level']);
  assert.equal(kicks.length, 72);
  assert.deepEqual(kicks.slice(0, -1).map(furyOutcome).filter(Boolean), []);
  assert.deepEqual(kicks.slice(-1).map(furyOutcome), ['level']);
  assert.deepEqual(standStill(s).map(furyOutcome).filter(Boolean), ['death']);
});

void test('a peer mute after a missed clear and a missed demolition preserves both without paying the win twice', () => {
  const { s, before, won, round } = finish();
  const key = FURY_SAVE.key;
  const kv = new FakeKv({ [key]: encodeSave(FURY_SAVE, before) });
  const store = openStore(FURY_SAVE, kv, new FakeLifecycle());
  try {
    kv.writes = 'quota';
    assert.equal(
      store.commit(() => won, recoverFurySave),
      'quota',
    );
    assert.equal(
      store.commit((save) => bankFuryRun(save, s, false), recoverFurySave),
      'quota',
    );
    kv.external(key, encodeSave(FURY_SAVE, { ...before, music: false }));
    const expected = {
      ...afterBonus(won, 1066),
      music: false,
      demolition: [{ target: round.target, lap: 0, rules: RULES, ticks: 1066 }],
    };
    assert.deepEqual(store.read(), expected);
    kv.writes = 'ok';
    assert.equal(
      store.commit((save) => bankFuryRun(save, s, false), recoverFurySave),
      'ok',
    );
    assert.deepEqual(decodeSave(FURY_SAVE, (k) => kv.get(k)).value, expected);
  } finally {
    store.close();
  }
});

void test('a prop timeout and a Continue skip exactly the same intermission on an earned Rampage with all Honey spent', () => {
  const { s } = bossBout(14, 11, 0, ['disco', 'honey']);
  s.meter.rage = 0.999;
  playFury(s, (now) => now.phase === 'travel');
  const before = { ...FURY_SAVE.fresh(), run: s.checkpoint };
  const paid = bankFuryRun(before, s, false);
  const text = encodeSave(FURY_SAVE, paid);
  const saved = decodeSave(FURY_SAVE, () => text).value;
  const cold = createFury({ seed: s.seed, resume: saved.run });
  for (let t = 0; t < 216; t++) stepOnce(s);
  assert.equal(s.phase, 'demolition');
  for (let t = 0; t < 425 + 5400 + 540; t++) stepOnce(s);
  assert.equal(s.phase, 'intro');
  const ticks = saved.run?.rampage?.ticks;
  assert.equal(ticks, 582);
  assert.equal(saved.run?.rampage?.passenger, 'rigor');
  assert.equal(Math.round((s.meter.until - s.time) / STEP), ticks);
  assert.equal(cold.meter.until, ticks * STEP);
  assert.equal(cold.meter.stretch, 4);
  assert.equal(cold.tally.combo, 14);
  assert.equal(cold.tally.combo, s.tally.combo);
  assert.deepEqual(cold.tape, [1]);
  assert.deepEqual(cold.checkpoint, saved.run);
  assert.deepEqual(s.checkpoint, afterBonus(saved, 5400).run);
});
