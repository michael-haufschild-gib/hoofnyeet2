import assert from 'node:assert/strict';
import test from 'node:test';
import {
  createAudioClock,
  planCue,
} from '../../../../packages/audio/src/index';
import { stream } from '../../../../packages/core/src/index';
import { FakeFrames } from '../../../../packages/testkit/src/index';
import { scoreDesk } from './score-fixture';
import { FURY_CUES } from '../../src/audio/cues';
import { FURY_TRACKS } from '../../src/audio/music';
import { FuryCues } from '../../src/audio/player';
import { lapRate, TITLE_TRACK } from '../../src/sim/chart/music';
import { KNOCKOUT_TIME } from '../../src/sim/tuning';
import { bossBout } from '../combat/late-cast';

void test('every arena and boss recording loops on one source through a full round and a slow output with both toggles', async () => {
  for (const { sound } of Object.values(FURY_TRACKS)) {
    if (sound === TITLE_TRACK) continue;
    const rate = lapRate(48);
    const { audio, music, frames, context, engine } = await scoreDesk(sound, {
      outputLatency: 0.18,
    });
    music.restart();
    music.cue(sound, rate, 0.3);
    music.begin();
    for (let tick = 1; tick <= 30 * 30; tick++) {
      if (tick === 90) audio.setMix({ music: false, effects: true });
      if (tick === 390) audio.setMix({ music: true, effects: false });
      frames.frame(1000 + (tick * 1000) / 30);
      music.mark();
      music.follow(tick / 30);
    }
    const [loop] = context.started;
    assert.equal(context.started.length, 1, sound);
    assert.equal(loop?.buffer, engine.sounds.buffer(sound));
    assert.equal(loop?.loop, true);
    const downbeat = sound === 'afterlife' ? 5 : 0;
    assert.equal(loop?.loopStart, downbeat);
    assert.equal(loop?.offset, downbeat);
    assert.equal(loop?.loopEnd, 30);
    assert.equal(loop?.playbackRate.value, rate);
    await engine.dispose();
  }
});

void test('the first gesture after a locked count-in joins the current bar without replaying the missed music', async () => {
  const { context, music, frames, engine } = await scoreDesk('farm', {
    autoplay: 'gesture',
  });
  music.restart();
  music.cue('farm', 1, 0.3);
  music.begin();
  frames.frame(6300);
  music.follow(5.3);
  assert.equal(context.started.length, 0);
  context.gesture(() => engine.device.unlock('pointerup'));
  await context.settle();
  music.follow(5.3);
  assert.equal(context.started.length, 1);
  const track = context.started[0];
  assert.equal(track?.loop, true);
  assert.ok(track && Math.abs(track.offset - 5) < 0.1);
  await engine.dispose();
});

void test('a music-only pause with a stale first output timestamp makes one correction on the resumed beat', async () => {
  const render = new FakeFrames(1000);
  const { audio, engine, frames, music, context } = await scoreDesk('farm', {
    render,
  });
  const host = createAudioClock(engine.device, frames);
  context.timestamps = 'zero';
  context.baseLatency = 256 / 48_000;
  context.outputLatency = 0.032;
  audio.setMix({ music: true, effects: false });
  music.restart();
  music.cue('farm', 1, 0.3);
  music.begin();
  host.rebase(0);
  frames.frame(3000);
  render.frame(3000);
  const held = host.now();
  music.follow(held);
  const pause = engine.device.suspend();
  audio.menu.press();
  render.frame(render.ms + 32);
  await pause;
  frames.frame(frames.ms + 32 + 1466.6);
  // Model Chrome's first resume estimate with an output stamp one
  // 26.7 ms release behind page time and a stationary render head.
  render.frame(frames.ms - 26.667);
  context.timestamps = 'live';
  await engine.device.resume();
  host.rebase(held);
  const wake = frames.ms;
  const head = render.ms;
  frames.frame(wake + 15.5);
  music.mark();
  music.follow(host.now());
  assert.ok(Math.abs((music.drift ?? 0) - 0.063762) < 0.001);
  const lead = host.device(host.now()) - context.currentTime;
  assert.ok(Math.abs(lead - 0.009857) < 0.001);
  const firstStop = context.started[0]?.stopAt;
  context.timestamps = 'zero';
  for (const elapsed of [32, 48, 64]) {
    frames.frame(wake + elapsed + 1);
    render.frame(head + elapsed);
    music.follow(host.now());
  }
  assert.equal(context.started.length, 2);
  assert.equal(firstStop, null);
  const corrected = context.started[1];
  if (!corrected || corrected.startAt === null)
    throw new Error('No corrected track');
  assert.ok(
    Math.abs(corrected.startAt - corrected.offset - host.device(0.3)) < 0.001,
  );
  host.dispose();
  await engine.dispose();
});

void test('host skips before and after the Afterlife downbeat correct immediately at zero and high output latency', async () => {
  for (const outputLatency of [0, 0.18]) {
    const { music, context, frames, engine } = await scoreDesk('afterlife', {
      outputLatency,
    });
    const host = createAudioClock(engine.device, frames);
    music.restart();
    music.cue('afterlife', 1.25, 3.3);
    music.begin();
    host.rebase(0);
    for (const [time, expected] of [
      [0, 2],
      [4, 3],
    ] as const) {
      frames.frame(frames.ms + 500 + time * 1000);
      host.rebase(time);
      music.follow(host.now());
      assert.equal(context.started.length, expected);
      const voice = context.started.at(-1);
      if (!voice || voice.startAt === null)
        throw new Error('No corrected track');
      assert.equal(voice.loopStart, 5);
      const beat = voice.startAt - (voice.offset - 5) / 1.25;
      assert.ok(Math.abs(beat - host.device(3.3)) < 0.001);
    }
    host.dispose();
    await engine.dispose();
  }
});

void test('the winning blow cuts a previous nuke and leaves its freeze to the hoof, breakup, loot and bell', async () => {
  const { audio, engine, context, music } = await scoreDesk('boss-act3');
  music.cue('boss-act3', 1, 0);
  const heard: string[] = [];
  const cues = new FuryCues({ play: (cue) => heard.push(cue) }, audio);
  const { s } = bossBout(23);
  const at = { cue: 'nuke', key: '1', whenS: 0 };
  const rng = stream(11, 'nuke', 0);
  const nuke = planCue(FURY_CUES.named.nuke, undefined, s, at, rng);
  if (!nuke) throw new Error('No launch');
  await engine.sounds.decode('nuclear', new Uint8Array(232000), {
    group: 'nuke',
    use: 'effect',
  });
  assert.equal(engine.play(nuke), 'started');
  const fallout = context.started.at(-1);
  cues.at(1, s);
  cues.play('scissor-shave');
  s.phase = 'clear';
  s.since = s.time;
  cues.at(2, s);
  cues.play('kick-perfect');
  cues.play('blast');
  cues.play('scissor-shave');
  cues.play('boss-wind');
  cues.play('unminced');
  cues.play('boss-crack');
  music.cue(null, 1, s.time);
  assert.equal(
    fallout?.stopAt,
    context.currentTime + 256 / context.sampleRate + 0.005,
  );
  s.time += 0.6;
  cues.at(3, s);
  cues.play('rain-piano');
  cues.play('boss-slam');
  cues.play('boss-pop');
  cues.play('loot-coin');
  cues.play('last-bell');
  s.time = s.since + KNOCKOUT_TIME;
  cues.at(4, s);
  cues.play('gavel');
  assert.deepEqual(heard, [
    'scissor-shave',
    'kick-perfect',
    'boss-wind',
    'unminced',
    'boss-crack',
    'boss-slam',
    'boss-pop',
    'loot-coin',
    'last-bell',
    'gavel',
  ]);
});

void test('a combo on the winning hit leaves the crowd to the delayed victory cheer', () => {
  const { s } = bossBout(1);
  const rule = FURY_CUES.on.combo;
  if (!rule) throw new Error('No combo cue');
  const at = { cue: 'combo', key: '1', whenS: 0 };
  const event = { type: 'combo', n: 10 } as const;
  const play = () => planCue(rule, event, s, at, stream(11, 'combo', 0));
  assert.equal(play()?.sound, 'crowd');
  s.phase = 'clear';
  assert.equal(play(), null);
});
