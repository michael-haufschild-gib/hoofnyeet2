import assert from 'node:assert/strict';
import test from 'node:test';
import {
  InputLogRecorder,
  replay,
  Runner,
} from '../../../../packages/core/src/index';
import { ManualClock } from '../../../../packages/testkit/src/index';
import { bankFuryRun, bankFuryTime } from '../../src/progress';
import { defaultFurySave } from '../../src/save/save';
import { furyClock } from '../../src/sim/clock';
import { type FuryAction, furySim } from '../../src/sim/def';
import type { FuryOptions } from '../../src/sim/fresh';
import { createFury } from '../../src/sim/sim';
import type { FuryEvent, FuryState } from '../../src/sim/types/types';
import { playButtons } from '../combat/entrants';
import {
  perfectBot,
  playFury,
  recordFury,
  standStill,
  stepOnce,
} from '../support/fury-bot';

const seed = 11;

function time(s: FuryState, runTicks: number, levelTicks = runTicks) {
  assert.deepEqual(furyClock(s), { runTicks, levelTicks, partial: false });
}

function lose() {
  const s = createFury({ seed });
  standStill(s);
  assert.equal(s.phase, 'dead');
  return s;
}

void test('intro, waves, the boss and the fatal tick count while victory, perk dwell, travel and the idle report stay fixed', () => {
  const s = createFury({ seed });
  time(s, 0);
  const start = furyClock(s);
  for (let i = 0; i < 144; i++) stepOnce(s);
  time(s, 144);
  assert.equal(start.runTicks, 0);
  playFury(s, (now) => now.phase === 'clear');
  const clear = s.step;
  time(s, clear);
  for (let i = 0; i < 9000; i++) stepOnce(s);
  assert.equal(s.phase, 'pick');
  time(s, clear);
  playButtons(s, { pick: 0 });
  assert.equal(s.phase, 'travel');
  const banked = bankFuryRun(defaultFurySave(), s, null, false);
  time(s, clear);
  playFury(s, (now) => now.stop === 1);
  time(s, clear, 0);
  const entry = s.step;
  standStill(s);
  const lost = s.step - entry;
  time(s, clear + lost, lost);
  const cold = createFury({ seed, resume: banked.run });
  standStill(cold);
  time(cold, clear + lost, lost);
  for (let i = 0; i < 3600; i++) stepOnce(s);
  time(s, clear + lost, lost);
  assert.equal(s.step, entry + lost);
});

void test('Again and Continue each include three seconds once and a paused count-in buys no clock ticks', () => {
  const lost = lose();
  const banked = bankFuryRun(defaultFurySave(), lost, null, true);
  const fromTitle = createFury({ seed, resume: banked.run });
  const again = createFury({ seed, resume: lost.checkpoint, retry: 'death' });
  time(again, lost.step);
  assert.equal(again.goTick, 504);
  assert.equal(fromTitle.goTick, 504);
  const clock = new ManualClock(1000);
  const runner = new Runner(furySim, again, { clock, stall: 'play-on' });
  for (let i = 0; i < 10; i++) {
    clock.advance(0.125);
    runner.frame(() => {});
  }
  time(again, lost.step + 150);
  runner.pause('user');
  clock.advance(300);
  runner.frame(() => {});
  time(again, lost.step + 150);
  runner.resume();
  clock.advance(1);
  assert.equal(runner.frame(() => {}).stall, 'rebased');
  time(again, lost.step + 150);
  standStill(again);
  standStill(fromTitle);
  assert.equal(again.step, fromTitle.step);
  time(again, lost.step + again.step);
  time(fromTitle, lost.step + fromTitle.step);
});

void test('Pause Start Over twice carries only time and the earned checkpoint through a recorded replay and death', () => {
  const first = lose();
  const save = bankFuryRun(defaultFurySave(), first, null, true);
  const s = createFury({ seed, resume: save.run });
  for (let i = 0; i < 604; i++) playButtons(s, 'R', 'L');
  const next = createFury({
    seed,
    resume: s.checkpoint,
    restarted: furyClock(s),
  });
  time(next, first.step + 604);
  assert.equal(next.goTick, undefined);
  assert.equal(next.checkpoint.tries, 1);
  assert.deepEqual(next.checkpoint, save.run);
  for (let i = 0; i < 120; i++) stepOnce(next);
  const options = { seed, resume: next.checkpoint, restarted: furyClock(next) };
  const out: FuryEvent[] = [];
  const state = furySim.create(options, out);
  const recorder = new InputLogRecorder<FuryAction, FuryOptions>(
    furySim,
    options,
    state,
    out,
  );
  while (state.phase !== 'dead' && state.step < 4000) {
    out.length = 0;
    furySim.step(state, [], out);
    recorder.stepped(state.step, state, out);
  }
  const replayed = replay(furySim, recorder.log());
  assert.equal(replayed.mismatch, null);
  assert.deepEqual(replayed.state, state);
  time(state, first.step + 724 + state.step);
  assert.equal(options.restarted.runTicks, first.step + 724);
  const nextSave = bankFuryRun(save, state, null, true);
  assert.equal(nextSave.run?.tries, 2);
  assert.deepEqual(nextSave.run?.clock, furyClock(state));
});

void test('Flee updates only a matching campaign clock and remaining GO while a new attempt, changed save and Daily never replace it', () => {
  const first = lose();
  const save = bankFuryRun(defaultFurySave(), first, null, true);
  const s = createFury({ seed, resume: save.run });
  for (let i = 0; i < 360; i++) playButtons(s, 'L', 'R');
  const banked = bankFuryTime(save, s, null);
  assert.deepEqual(banked, {
    ...save,
    run: {
      ...save.run,
      pending: 144,
      clock: {
        runTicks: first.step + 360,
        levelTicks: first.step + 360,
        partial: false,
      },
    },
  });
  const next = createFury({ seed, resume: banked.run });
  time(next, first.step + 360);
  assert.equal(bankFuryTime(banked, s, null), banked);
  assert.equal(bankFuryTime(save, s, '2026-12-20'), save);
  const replacement = createFury({ seed });
  stepOnce(replacement);
  assert.equal(
    bankFuryTime(save, replacement, null, { stop: 0, previous: save.run }),
    save,
  );
  const daily = bankFuryRun(save, first, '2026-12-20', true);
  assert.equal(daily.run, save.run);
  const dailyAgain = createFury({
    seed,
    resume: first.checkpoint,
    retry: 'death',
  });
  standStill(dailyAgain);
  time(dailyAgain, first.step + dailyAgain.step);
  const second = bankFuryRun(daily, dailyAgain, '2026-12-20', true);
  assert.equal(second.run, save.run);
  time(createFury({ seed }), 0);
});

function fixedRate(hz: number) {
  const s = createFury({ seed });
  const clock = new ManualClock();
  const runner = new Runner(furySim, s, { clock, stall: 'play-on' });
  for (let frame = 1; frame <= 20 * hz && s.phase !== 'dead'; frame++) {
    clock.ms = (frame * 1000) / hz;
    runner.frame(() => {});
  }
  assert.equal(s.phase, 'dead');
  return furyClock(s);
}

void test('an identical idle loss on 24, 60 and 144 Hz displays lands on the same last fight tick', () => {
  const expected = furyClock(lose());
  for (const hz of [24, 60, 144]) assert.deepEqual(fixedRate(hz), expected);
});

void test('the same stamped kicks through the boss pay identical time and score across uneven rendering and an interrupted intro', () => {
  const plan = recordFury({ seed }, perfectBot, (s) => s.phase === 'clear');
  assert.equal(plan.state.phase, 'clear');
  for (const hz of [24, 30, 59.94, 90, 120, 144]) {
    const s = createFury({ seed });
    const clock = new ManualClock();
    const runner = new Runner(furySim, s, { clock, stall: 'play-on' });
    if (hz === 24) {
      clock.advance(2.5);
      assert.equal(runner.frame(() => {}).stall, 'rebased');
    }
    const start = clock.ms;
    let next = 0;
    for (let n = 1; n < hz * 60 && s.phase !== 'clear'; n++) {
      const elapsed = ((n + (n % 2 ? 0.32 : 0)) * 1000) / hz;
      for (let press = plan.inputs[next]; press; press = plan.inputs[++next]) {
        const at = ((press[0] - 0.5) * 1000) / furySim.hz;
        if (at > elapsed) break;
        runner.input(press[1], start + at);
      }
      clock.ms = start + elapsed;
      runner.frame(() => {});
    }
    assert.equal(s.phase, 'clear');
    assert.equal(runner.dropped, 0);
    assert.equal(next, plan.inputs.length);
    assert.deepEqual(s.tally, plan.state.tally);
    time(s, plan.end);
  }
});
