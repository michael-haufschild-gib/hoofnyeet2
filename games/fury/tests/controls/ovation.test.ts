import assert from 'node:assert/strict';
import test from 'node:test';
import { scoreDesk } from './score-fixture';
import { FuryCues } from '../../src/audio/player';
import { bossTrack, lapRate } from '../../src/sim/chart/music';
import { STEP } from '../../src/sim/tuning';
import { bossBout } from '../combat/late-cast';
import { playFury, stepOnce } from '../support/fury-bot';

async function ceremony(stop = 0) {
  const { s } = bossBout(stop, 11, 3333);
  const track = bossTrack(stop);
  const { audio, context, music, frames, engine, takes } = await scoreDesk(
    track,
    { outputLatency: 0.14 },
  );
  music.cue(track, lapRate(stop), s.grid.zero);
  const cues = new FuryCues({ play: (cue) => assert.fail(cue) }, audio);
  const played = playFury(s, (state) => state.phase === 'clear');
  assert.equal(s.phase, 'clear');
  const win = s.step;
  const heard: [number, string | undefined][] = [];
  const through = (last: number) => {
    while (s.step - win <= last) {
      const tick = s.step - win;
      frames.ms += 1000 * STEP;
      context.finish();
      const n = context.started.length;
      cues.at(s.step, s);
      if (tick === 0) {
        for (const e of played) {
          if (e.type === 'music') music.cue(e.track, e.rate, e.zero);
        }
      }
      music.accompany(s);
      music.accompany(s);
      for (const source of context.started.slice(n)) {
        assert.equal(source.startAt, context.currentTime);
        heard.push([
          tick,
          Object.keys(takes).find(
            (id) => engine.sounds.buffer(id) === source.buffer,
          ),
        ]);
      }
      stepOnce(s);
    }
  };
  return { s, through, context, heard, music, frames };
}

void test('a finishing hoof replaces the boss theme on the same tick and strikes a second chord at the breakup', async () => {
  const { through, context, heard, s } = await ceremony();
  through(60);
  assert.deepEqual(heard, [
    [0, 'frog-tom'],
    [0, 'upgrade'],
    [15, 'marrow'],
    [30, 'marrow'],
    [45, 'marrow'],
    [60, 'frog-tom'],
    [60, 'upgrade'],
  ]);
  const first = context.started[2];
  assert.equal(first?.offset, 576 / 44_100);
  assert.equal(Math.round((first?.playbackRate.value ?? 0) * 392), 196);
  assert.equal(first?.stopAt, context.currentTime + 0.005);
  assert.equal(context.started.at(-1)?.playbackRate.value, 1);
  through(414);
  assert.deepEqual(
    heard.filter(([tick]) => tick === 150),
    [
      [150, 'tooth-plink'],
      [150, 'frog-tom'],
    ],
  );
  assert.equal(s.phase, 'pick');
  assert.equal(context.live().length, 0);
});

void test('a slow audio output and a menu during the charge leave the last rising note and pop on their visible ticks', async () => {
  const { through, music, heard, frames, context } = await ceremony(20);
  through(30);
  const pitch = context.started.at(-1)?.playbackRate.value;
  assert.equal(Math.round((pitch ?? 0) * 295), 462);
  music.hold();
  frames.ms += 5000;
  context.finish();
  assert.equal(context.live().length, 0);
  through(60);
  assert.deepEqual(heard.slice(4), [
    [45, 'marrow'],
    [60, 'frog-tom'],
    [60, 'upgrade'],
  ]);
});

void test('the music toggle silences the charge and each rank gets its own short answer when music returns', async () => {
  for (const grade of ['S', 'A', 'B', 'C'] as const) {
    const { through, music, heard, s, context } = await ceremony();
    music.setAudible(false);
    through(197);
    assert.deepEqual(heard, []);
    s.rank = grade;
    music.setAudible(true);
    through(414);
    const last = context.started.at(-1);
    const hz = heard.at(-1)?.[1] === 'marrow' ? 295 : 1496;
    assert.equal(heard[0]?.[0], 198);
    assert.equal(
      Math.round((last?.playbackRate.value ?? 0) * hz),
      { S: 784, A: 587, B: 392, C: 196 }[grade],
    );
    assert.equal(context.live().length, 0);
  }
});
