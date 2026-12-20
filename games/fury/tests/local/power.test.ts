import assert from 'node:assert/strict';
import test from 'node:test';
import { stateHash } from '../../../../packages/core/src/index';
import { GUARD_TICKS, specialEndTick } from '../../src/sim/combat/special';
import { specialCharge } from '../../src/sim/combat/charge';
import { furySim } from '../../src/sim/def';
import { FOOTWORK } from '../../src/sim/footwork';
import { STEP } from '../../src/sim/tuning';
import { commandShow } from '../../src/sim/types/command';
import { specialCost } from '../../src/sim/types/special';
import type { FuryEvent, FuryState } from '../../src/sim/types/types';
import { chargedWave, marchingSheep, playButtons } from '../combat/entrants';
import { type LocalAction, stepLocalPower } from '../../src/local-power';

const press = '__furyOneTap';

function play(s: FuryState, ...actions: LocalAction[]) {
  const out: FuryEvent[] = [];
  stepLocalPower(s, actions, out);
  return out;
}

function fight() {
  const s = chargedWave();
  marchingSheep(s, 500, 1);
  return s;
}

function launch(s: FuryState) {
  const show = s.meter.special?.footwork;
  if (!show) assert.fail('No POWER performance at ' + s.step);
  return show;
}

void test('one debug POWER down starts the actual score and pays each contact once without spending gold', () => {
  for (const hits of [0, specialCost(0)]) {
    const s = fight();
    s.tally.hits = hits;
    for (const side of [-1, 1] as const)
      for (let i = 0; i < 8; i++) {
        const e = marchingSheep(s, s.time, side);
        e.hard = true;
        e.wait = true;
      }
    const events = play(s, press);
    const { code, side } = launch(s);
    assert.deepEqual(
      events.filter((e) => e.type === 'special'),
      [
        {
          type: 'special',
          stage: 'fire',
          id: 'quake',
          footwork: { code, side },
        },
      ],
    );
    const show = commandShow(code);
    const receipts = [];
    const impacts = [];
    for (let tick = 0; tick < show.ticks; tick++) {
      for (const e of tick ? play(s) : events) {
        if (e.type === 'footwork') receipts.push(e);
        if (e.type === 'hit' && e.footwork)
          impacts.push([tick, e.footwork.code]);
      }
    }
    assert.deepEqual(receipts, [
      { type: 'footwork', code, side, points: 500 * (show.tier + 1) },
    ]);
    assert.deepEqual(
      impacts,
      show.strikes.flatMap((b) =>
        Array.from({ length: b.count === 'all' ? 16 : b.count }, () => [
          b.tick,
          code,
        ]),
      ),
    );
    assert.equal(s.tally.lastSpecial, undefined);
    assert.equal(specialCharge(s), hits);
  }
});

void test('fresh debug POWER downs start consecutive performances on their input ticks', () => {
  const s = fight();
  const codes = [];
  for (let i = 0; i < 3; i++) {
    const events = play(s, press);
    assert.equal(
      events.filter((e) => e.type === 'special' && e.stage === 'fire').length,
      1,
    );
    assert.equal(s.meter.special?.startTick, i + 1);
    codes.push(launch(s).code);
  }
  assert.equal(new Set(codes).size, 3);
  assert.deepEqual(
    s.meter.backing?.map((m) => m.footwork?.code),
    codes.slice(0, 2),
  );
  assert.equal(s.tally.lastSpecial, undefined);
});

void test('a debug batch during an ordinary SPECIAL waits to show each of the fifty acts once per deck', () => {
  const s = fight();
  playButtons(s, 'S');
  const ordinary = s.meter.special;
  if (!ordinary) assert.fail('Missing opening SPECIAL');
  play(s, ...FOOTWORK.map<LocalAction>(() => press));
  assert.equal(s.meter.special, ordinary);
  const codes = [];
  for (let i = 0; i < FOOTWORK.length; i++) {
    const current = s.meter.special;
    if (!current) assert.fail('Missing active move');
    const tail =
      current.footwork?.code === 'LRXLL.RX'
        ? Math.round(1.75 / STEP) - 1
        : GUARD_TICKS;
    const through = specialEndTick(current) + tail;
    while (s.step < through && s.phase !== 'dead') {
      const before = play(s);
      assert.equal(
        before.some((e) => e.type === 'special' && e.stage === 'fire'),
        false,
      );
    }
    const opened = play(s);
    assert.equal(
      opened.filter((e) => e.type === 'special' && e.stage === 'fire').length,
      1,
    );
    const mark = launch(s);
    assert.equal(mark.side, FOOTWORK.find((f) => f.code === mark.code)?.side);
    codes.push(mark.code);
  }
  assert.deepEqual([...codes].sort(), FOOTWORK.map((f) => f.code).sort());
  for (let i = 0; i < 425; i++) play(s);
  assert.equal(s.meter.special, undefined);
});

void test('a pause cancel discards outstanding POWER requests but lets the current choreography finish', () => {
  const s = fight();
  play(s, press, press, press);
  const first = launch(s);
  play(s, 'cancel');
  assert.deepEqual(launch(s), first);
  for (let i = 0; i < 430; i++)
    assert.equal(
      play(s).some((e) => e.type === 'special' && e.stage === 'fire'),
      false,
    );
  play(s, 'cancel', press);
  play(s);
  assert.notEqual(launch(s).code, first.code);
});

void test('intro, countdown, intermission and finished screens discard POWER without arming future hits', () => {
  for (const phase of [
    'intro',
    'pick',
    'lull',
    'dead',
    'clear',
    'travel',
  ] as const) {
    const s = fight();
    s.phase = phase;
    const plain = structuredClone(s);
    play(s, press);
    playButtons(plain);
    assert.equal(stateHash(s), stateHash(plain), phase);
  }
  const s = fight();
  s.goTick = 3;
  for (let i = 0; i < 3; i++) play(s, press);
  play(s);
  assert.equal(s.meter.special, undefined);
  assert.equal(
    play(s, press).some(
      (e) => e.type === 'special' && e.stage === 'fire' && e.footwork,
    ),
    true,
  );
  assert.equal(s.step, 5);
});

void test('a logged debug input stream reproduces draws and unmodified live input matches the shipping simulation', () => {
  const s = fight();
  const live = structuredClone(s);
  for (const key of ['L', 'R', 'P', 'sDown', 'sUp', 'cancel'] as const) {
    const events = play(s, key);
    assert.deepEqual(events, playButtons(live, key));
  }
  assert.equal(stateHash(s), stateHash(live));
  for (let i = 0; i < 480; i++) {
    const actions = i < 2 ? ([press] as const) : [];
    assert.deepEqual(play(s, ...actions), play(live, ...actions));
  }
  assert.equal(stateHash(s), stateHash(live));
  const retry = furySim.create({ seed: 11 }, []);
  assert.equal(Reflect.has(retry, press), false);
});

void test('a complete SP tap on the first resumed tick queues the requested act without reserving gold', () => {
  const s = fight();
  play(s, 'cancel', 'sDown', press, 'sUp');
  play(s);
  assert.equal(
    launch(s).side,
    FOOTWORK.find((f) => f.code === launch(s).code)?.side,
  );
  assert.equal(specialCharge(s), specialCost(s.stop));
});
