import assert from 'node:assert/strict';
import test from 'node:test';
import { replay, Runner, stateHash } from '../../../../packages/core/src/index';
import { ManualClock } from '../../../../packages/testkit/src/index';
import { furySim } from '../../src/sim/def';
import { createFury } from '../../src/sim/sim';
import { STEP } from '../../src/sim/tuning';
import { perfectBot, recordFury } from '../support/fury-bot';

void test('a player pause and a play-on hitch freeze the demolition clock and preserve the two stamped unpaused presses', () => {
  const clock = new ManualClock(100);
  const s = furySim.create({ seed: 11 }, []);
  s.phase = 'travel';
  s.stop = 14;
  s.since = STEP - 1.8;
  const run = new Runner(furySim, s, { clock, stall: 'play-on' });
  const draw = () => run.frame(() => {});
  clock.advance(0.125);
  draw();
  assert.equal(s.demolition?.ticks, 14);
  run.pause('user');
  clock.advance(400);
  run.input('L', clock.ms);
  draw();
  assert.equal(s.demolition?.ticks, 14);
  assert.equal(s.demolition?.damage, 0);
  run.resume();
  clock.advance(0.15);
  run.input('R', clock.ms);
  clock.advance(0.15);
  run.input('L', clock.ms);
  clock.advance(0.15);
  assert.equal(draw().stall, 'rebased');
  assert.equal(s.demolition?.ticks, 14);
  clock.advance(0.125);
  draw();
  assert.equal(s.demolition?.ticks, 29);
  assert.equal(s.demolition?.damage, 3);
  assert.equal(run.dropped, 1);
});

void test('the bot plays one timed act after level 75 and the recorded run replays the same clear and level 76', () => {
  const seed = 11;
  const resume = createFury({ seed }).checkpoint;
  resume.stop = 74;
  const options = { seed, resume };
  const { inputs, end, state } = recordFury(
    options,
    perfectBot,
    (s) => s.stop === 75 && s.phase === 'wave',
    120 * 90,
  );
  assert.equal(state.phase, 'wave');
  const header = {
    format: 1 as const,
    game: furySim.id,
    rules: furySim.rules,
    hz: furySim.hz,
    options,
    engine: {},
  };
  const recorded = replay(furySim, { header, inputs, end, checks: [] });
  const phases = recorded.events.flatMap(([, e]) =>
    e.type === 'phase' ? [e.phase] : [],
  );
  assert.deepEqual(phases.slice(-6), [
    'clear',
    'pick',
    'travel',
    'demolition',
    'intro',
    'wave',
  ]);
  assert.equal(recorded.summary.stops, 1);
  assert.equal(recorded.summary.deaths, 0);
  const blows = recorded.events.flatMap(([tick, e]) =>
    e.type === 'kick' && e.demolition ? [[tick, e.demolition.reaction]] : [],
  );
  assert.equal(blows.length, 32);
  assert.equal(blows.at(-1)?.[1], 'finish');
  assert.equal(stateHash(recorded.state), stateHash(state));
  const played = replay(furySim, {
    header,
    inputs,
    end,
    checks: recorded.checks,
  });
  assert.equal(played.mismatch, null);
  assert.deepEqual(played.summary, recorded.summary);
});
