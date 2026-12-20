import assert from 'node:assert/strict';
import test from 'node:test';
import { replay, Runner, stateHash } from '../../../../packages/core/src/index';
import {
  FakeGainNode,
  ManualClock,
} from '../../../../packages/testkit/src/index';
import { furySim } from '../../src/sim/def';
import { createFury } from '../../src/sim/sim';
import { STEP } from '../../src/sim/tuning';
import { playButtons } from '../combat/entrants';
import { soundHall } from '../opening/sound-room';
import { perfectBot, recordFury } from '../support/fury-bot';

function yardRunner(frames: number) {
  const clock = new ManualClock(100);
  const s = furySim.create({ seed: 11 }, []);
  s.phase = 'travel';
  s.stop = 14;
  s.since = STEP - 1.8;
  const run = new Runner(furySim, s, { clock, stall: 'play-on' });
  const draw = () => run.frame(() => {});
  for (let frame = 0; frame < frames; frame++) {
    clock.advance(0.125);
    draw();
  }
  return { clock, s, run, draw };
}

void test('two presses stamped across GO before one draw discard the countdown press and keep the live one', () => {
  const { clock, s, run, draw } = yardRunner(28);
  // Travel ends on tick one, so absolute ticks 426 and 427 straddle GO.
  clock.advance(5.5 * STEP);
  run.input('R', clock.ms);
  clock.advance(STEP);
  run.input('L', clock.ms);
  draw();
  assert.equal(s.step - s.levelStep, 425);
  assert.equal(s.demolition?.damage, 0);
  assert.equal(run.pending, 1);
  assert.deepEqual(run.preview, ['L']);
  clock.advance(STEP);
  draw();
  assert.equal(s.step - s.levelStep, 426);
  assert.equal(s.demolition?.ticks, 1);
  assert.equal(s.demolition?.damage, 2);
  assert.equal(run.pending, 0);
  assert.equal(run.dropped, 0);
});

void test('a player pause and a play-on hitch freeze the demolition clock and preserve the two stamped unpaused presses', () => {
  const { clock, s, run, draw } = yardRunner(29);
  clock.advance(5.5 * STEP);
  draw();
  assert.equal(s.step - s.levelStep, 439);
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
  assert.equal(blows.length, 88);
  assert.equal(blows.at(-1)?.[1], 'finish');
  const arrival = recorded.events.find(
    ([, e]) => e.type === 'phase' && e.phase === 'demolition',
  )?.[0];
  if (arrival === undefined) assert.fail('Missing demolition entry');
  const presses = inputs.filter(
    ([tick]) => tick > arrival && tick <= state.levelStep,
  );
  assert.equal(presses.length, 88);
  assert.equal(presses[0]?.[0], arrival + 426);
  assert.deepEqual(blows[0], [arrival + 426, 'dent']);
  assert.deepEqual(blows.at(-1), [arrival + 425 + 1306, 'finish']);
  assert.equal(state.levelStep, arrival + 425 + 1306 + 540);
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

void test('the music-only demolition previews bar five through timeout then fades into the original intro beat', async (t) => {
  const { engine, audio, frames, context } = await soundHall(t);
  audio.setMix({ effects: false, music: true });
  const bytes = new Uint8Array(30 * context.sampleRate);
  await engine.sounds.decode('office', bytes, {
    group: 'fury:track:office',
    use: 'music',
  });
  const s = furySim.create({ seed: 11 }, []);
  s.stop = 14;
  s.phase = 'travel';
  s.since = STEP - 1.8;
  audio.music.begin();
  frames.frame(frames.ms + 1000 * STEP);
  playButtons(s);
  assert.equal(s.demolition?.ticks, 0);
  audio.music.demolition(s);
  const bed = context.started[0];
  if (!bed) throw new Error('Missing demolition music');
  assert.equal(bed.buffer, engine.sounds.buffer('office'));
  assert.equal(bed.playbackRate.value, 0.9);
  assert.ok(Math.abs(bed.offset - (16 * 60) / 116) < 0.001);
  const gain = bed.outputs[0];
  assert.ok(gain instanceof FakeGainNode);
  assert.deepEqual(
    gain.gain.events.map((e) => e.value),
    [0, 0.56],
  );
  for (let i = 0; i < 425 + 5400 + 540; i++) {
    frames.frame(frames.ms + 1000 * STEP);
    for (const ev of playButtons(s))
      if (ev.type === 'music') audio.music.cue(ev.track, ev.rate, ev.zero);
    audio.music.follow(s.time, s.phase);
  }
  assert.equal(s.phase, 'intro');
  assert.equal(context.started.length, 2);
  assert.equal(gain.gain.events.at(-1)?.value, 0);
  assert.ok(Math.abs((bed.stopAt ?? 0) - context.currentTime - 0.5) < 0.001);
  const intro = context.started[1];
  if (!intro) throw new Error('Missing level intro');
  assert.equal(intro.buffer, bed.buffer);
  assert.equal(intro.offset, 0);
  const opened = intro.outputs[0];
  assert.ok(opened instanceof FakeGainNode);
  assert.equal(opened.gain.value, 1);
  assert.ok(Math.abs((intro.startAt ?? 0) - context.currentTime - 0.3) < 0.001);
  assert.equal(intro.stopAt, null);
});
