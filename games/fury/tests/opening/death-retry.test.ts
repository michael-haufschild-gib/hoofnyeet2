import assert from 'node:assert/strict';
import test from 'node:test';
import {
  InputLogRecorder,
  Runner,
  replay,
} from '../../../../packages/core/src/index';
import { ManualClock } from '../../../../packages/testkit/src/index';
import { type FuryAction, furySim, summarizeFury } from '../../src/sim/def';
import type { FuryOptions } from '../../src/sim/fresh';
import { createFury, stepFury, tapFury } from '../../src/sim/sim';
import { playButtons, checkBankedTap } from '../combat/entrants';
import { specialCharge, specialReady } from '../../src/sim/combat/charge';
import type { PerkId } from '../../src/sim/types/perk-ids';
import type { FuryEvent } from '../../src/sim/types/types';
import { perfectBot, standStill } from '../support/fury-bot';

function death(stop: number, perks: PerkId[] = ['honk']) {
  const seed = 11;
  const start = createFury({ seed, perks });
  const resume = { ...start.checkpoint, stop };
  resume.tally.hits = 20;
  const s = createFury({ seed, resume });
  standStill(s);
  assert.equal(s.phase, 'dead');
  assert.equal(s.checkpoint.tries, 1);
  return { seed, resume: s.checkpoint };
}

function withoutCount(lost: ReturnType<typeof death>) {
  const resume = { ...lost.resume };
  delete resume.pending;
  return { ...lost, resume };
}

const mash: FuryAction[] = [
  'L',
  'R',
  'S',
  'X',
  { pick: 0 },
  'P',
  { key: 'R', held: 'P' },
  'sDown',
  { key: 'P', held: 'S' },
  'sUp',
  'cancel',
  'L',
  'L',
  'P',
  'sDown',
];

for (const [stop, reveal] of [
  [0, 144],
  [4, 66],
] as const) {
  void test(`Again on level ${stop + 1} rejects every button for the reveal and three seconds, then accepts a fresh kick on GO`, () => {
    const lost = death(stop);
    const out: FuryEvent[] = [];
    const s = furySim.create({ ...lost, retry: 'death' }, out);
    const ordinary = createFury(withoutCount(lost));
    assert.equal(createFury(lost).goTick, reveal + 360);
    assert.deepEqual(s.checkpoint, {
      ...lost.resume,
      tally: { ...lost.resume.tally, forfeitedAt: 20 },
    });
    assert.equal(lost.resume.tally.forfeitedAt, undefined);
    assert.equal(specialCharge(ordinary), 0);
    assert.equal(specialCharge(s), 0);
    assert.equal(s.goTick, reveal + 360);
    assert.equal(s.grid.zero, ordinary.grid.zero + 3);
    const held = structuredClone([s.tally, s.pony, s.meter, s.gadgets]);
    out.length = 0;
    for (let tick = 1; tick < reveal + 360; tick++) furySim.step(s, mash, out);
    assert.deepEqual([s.phase, s.step, s.stop], ['intro', reveal + 359, stop]);
    assert.deepEqual([s.tally, s.pony, s.meter, s.gadgets], held);
    assert.deepEqual(
      [s.inbox, s.enemies, s.missiles, s.chart, out],
      [[], [], [], [], []],
    );
    furySim.step(s, mash, out);
    for (let tick = 1; tick <= reveal; tick++) stepFury(ordinary);
    assert.deepEqual(
      [s.phase, ordinary.phase, ordinary.goTick],
      ['wave', 'wave', undefined],
    );
    assert.equal(s.step - s.levelStep, ordinary.step);
    assert.deepEqual(
      s.gadgets,
      ordinary.gadgets.map((g) => ({ ...g, next: g.next + 3 })),
    );
    assert.deepEqual(
      [s.pony, s.meter, s.tally],
      [ordinary.pony, ordinary.meter, ordinary.tally],
    );
    assert.deepEqual(s.inbox, []);
    assert.equal(s.footwork, undefined);
    assert.equal(s.meter.solo, undefined);
    furySim.step(s, ['L'], out);
    assert.equal(s.tally.whiffs, 1);
    assert.equal(s.pony.lastKick.side, -1);
    assert.equal(s.meter.special, undefined);
  });
}

function twoStops(options: FuryOptions) {
  const out: FuryEvent[] = [];
  const s = furySim.create(options, out);
  const recording = new InputLogRecorder<FuryAction, FuryOptions>(
    furySim,
    options,
    s,
    out,
  );
  const actions: FuryAction[] = [];
  while (s.stop < 1 || s.phase !== 'clear') {
    if (s.phase === 'dead' || s.step > 15000)
      assert.fail('Missed second clear');
    out.length = 0;
    actions.length = 0;
    if (options.retry && s.step < 504) actions.push(...mash);
    else perfectBot(s, (action) => actions.push(action));
    for (const action of actions) recording.input(s.step + 1, action);
    furySim.step(s, actions, out);
    recording.stepped(s.step, s, out);
  }
  const log = recording.log();
  const result = replay(furySim, log);
  assert.equal(result.mismatch, null);
  assert.deepEqual(result.state, s);
  assert.equal(s.goTick, undefined);
  return summarizeFury(s, result.events);
}

void test('replaying Again adds three seconds to the failed level alone and preserves score, coins and deaths', () => {
  const lost = death(0, []);
  const keep = twoStops(withoutCount(lost));
  const again = twoStops({ ...lost, retry: 'death' });
  assert.deepEqual(again, {
    ...keep,
    end: keep.end + 360,
    levelSeconds: [Number(keep.levelSeconds[0]) + 3, keep.levelSeconds[1]],
  });
});

void test('pausing on two freezes the retry clock and a second death buys exactly one more count', () => {
  const clock = new ManualClock(1000);
  const lost = death(4);
  const s = furySim.create({ ...lost, retry: 'death' }, []);
  const runner = new Runner(furySim, s, { clock, stall: 'play-on' });
  const draw = () => runner.frame(() => {});
  const advance = (ticks: number) => {
    for (let i = 0; i < ticks; i++) {
      clock.advance(1 / furySim.hz);
      draw();
    }
  };
  clock.advance(0.002);
  advance(186);
  runner.pause('user');
  runner.input('S', clock.ms);
  clock.advance(42);
  draw();
  assert.deepEqual([s.step, s.goTick, s.phase], [186, 426, 'intro']);
  runner.resume();
  advance(239);
  runner.input('R', clock.ms + 1);
  advance(1);
  assert.deepEqual([s.step, s.phase, s.pony.whiffs], [426, 'wave', 0]);
  assert.equal(s.meter.special, undefined);
  standStill(s);
  assert.equal(s.checkpoint.tries, 2);
  const checkpoint = { seed: s.seed, resume: s.checkpoint };
  const again = createFury({ ...checkpoint, retry: 'death' });
  assert.equal(again.goTick, 426);
  assert.equal(createFury(checkpoint).goTick, 426);
});

void test('a physical SPECIAL held across GO and then released leaves the bank for the next fresh press', () => {
  for (const [stop, go] of [
    [0, 504],
    [4, 426],
  ] as const) {
    const lost = death(stop);
    const s = furySim.create({ ...lost, retry: 'death' }, []);
    assert.equal(specialCharge(s), 0);
    // A loaded pad makes a leaked release observable even with the new empty restart.
    s.tally.hits += 20;
    while (s.step < go - 2) playButtons(s);
    tapFury(s, -1);
    tapFury(s, 'P');
    assert.deepEqual(s.inbox, []);
    playButtons(s, 'sDown');
    playButtons(s);
    assert.equal(s.phase, 'wave');
    assert.equal(specialReady(s), true);
    for (let i = 0; i < 12; i++) playButtons(s);
    const release = playButtons(s, 'sUp');
    assert.deepEqual(
      release.filter((e) => e.type === 'special' || e.type === 'footwork'),
      [],
    );
    assert.equal(s.meter.solo, undefined);
    assert.equal(s.footwork, undefined);
    assert.equal(s.tally.lastSpecial, undefined);
    assert.equal(specialReady(s), true);
    const fresh = playButtons(s, 'sDown', 'sUp');
    assert.equal(fresh.find((e) => e.type === 'special')?.stage, 'fire');
    assert.equal(s.meter.special?.startTick, go + 14);
  }
});

void test('straddling GO with either order of SPECIAL and POWER cannot release a banked attack', () => {
  for (const first of ['sDown', 'P'] as const) {
    const lost = death(4);
    const s = furySim.create({ ...lost, retry: 'death' }, []);
    assert.equal(specialCharge(s), 0);
    s.tally.hits += 20;
    while (s.step < 425) playButtons(s);
    playButtons(s, first);
    assert.equal(s.step, 426);
    assert.equal(s.footwork, undefined);
    const chord =
      first === 'P'
        ? ({ key: 'S', held: 'P' } as const)
        : ({ key: 'P', held: 'S' } as const);
    const cues = playButtons(s, chord);
    cues.push(...playButtons(s, 'sUp'));
    for (let i = 0; i < 12; i++) cues.push(...playButtons(s));
    assert.deepEqual(
      cues.filter((e) => e.type === 'special' || e.type === 'footwork'),
      [],
    );
    checkBankedTap(s);
  }
});
