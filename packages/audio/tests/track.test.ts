import assert from 'node:assert/strict';
import test from 'node:test';
import { type MusicMeta, planMusic } from '../src/index.ts';
import {
  busOf,
  FakeAudioBuffer,
  gainOf,
  mixing,
  playingTrackRig,
  us,
  voice,
} from './support/rig.ts';

/** A 2 s track at 1 kHz behind a 100-sample encoder delay (629 with the decoder's), decoded tag-blind: its lead is 0.1 s. */
const tune: MusicMeta<'tune'> = {
  sound: 'tune',
  samples: 2000,
  rate: 1000,
  delaySamples: 629,
  paddingSamples: 50,
};
const other: MusicMeta<'other'> = { ...tune, sound: 'other' };

/** A rig at context time 0.5 s, with both tracks decoded tag-blind and context time = sim time + 1. */
async function band() {
  const r = await mixing();
  for (const id of ['tune', 'other'])
    r.buffers.set(id, new FakeAudioBuffer(1, 2679 * 48, 48_000));
  r.page.frame(1500);
  const device = (simS: number) => simS + 1;
  const plan = (m: MusicMeta, zeroS: number, nowS: number, rate = 1) =>
    planMusic(m, { rate, zeroS, nowS, decodedS: 2.679, device });
  return { ...r, plan };
}

void test('the same music cue planned again (sound and sim zero) keeps the voice playing, however late it is replanned', async () => {
  const { page, context, applier, plan } = await band();
  assert.equal(applier.music(plan(tune, 0, -0.5)), 'scheduled');
  page.frame(1800);
  assert.equal(applier.music(plan(tune, 0, 1.3)), 'kept');
  assert.equal(context.started.length, 1);
  const [source] = context.started;
  assert.deepEqual(gainOf(source).gain.events, []);
  assert.deepEqual(
    [source?.startAt, source?.offset, source?.loopStart, source?.loopEnd],
    [0.9, 0, 0.1, 2.1],
  );
});

void test('a new track fades the playing one out with a 0.08 s time constant and stops it 0.5 s on, and null fades or drops the last one', async () => {
  const { page, context, applier, plan } = await band();
  applier.music(plan(tune, -0.5, -0.5));
  page.frame(1700);
  assert.equal(applier.music(plan(other, 0.2, -0.3)), 'scheduled');
  const [old, next] = context.started;
  assert.deepEqual(gainOf(old).gain.events, [
    { type: 'set', value: 1, time: 0.7, timeConstant: 0 },
    { type: 'target', value: 0, time: 0.7, timeConstant: 0.08 },
    { type: 'set', value: Math.exp(-6), time: 1.18, timeConstant: 0 },
    { type: 'linear', value: 0, time: 1.2, timeConstant: 0 },
  ]);
  assert.deepEqual(
    [old?.stopAt, next?.stopAt, applier.count('music')],
    [1.2, null, 1],
  );
  assert.equal(applier.music(null), 'stopped');
  assert.deepEqual(
    [next?.startAt, next?.stopAt, next?.outputs, applier.count('music')],
    [1.1, 0.7, [], 0],
  );
});

void test('a track replaced before it starts is stopped before it sounds', async () => {
  const { context, applier, plan } = await band();
  applier.music(plan(tune, 2, 0));
  applier.music(plan(other, 3, 0));
  const [early] = context.started;
  assert.deepEqual([early?.stopAt, early?.outputs], [0.5, []]);
});

void test('reseek starts the track again on its new plan and crossfades over 20 ms, even with the same key', async () => {
  const { page, context, applier, plan } = await band();
  applier.music(plan(tune, -0.5, -0.5));
  page.frame(1600);
  assert.equal(applier.reseek(plan(tune, -0.5, -0.45)), 'started');
  const [old, again] = context.started;
  assert.deepEqual(gainOf(old).gain.events, [
    { type: 'set', value: 1, time: 0.6, timeConstant: 0 },
    { type: 'linear', value: 0, time: 0.62, timeConstant: 0 },
  ]);
  assert.deepEqual(gainOf(again).gain.events, [
    { type: 'set', value: 0, time: 0.6, timeConstant: 0 },
    { type: 'linear', value: 1, time: 0.62, timeConstant: 0 },
  ]);
  assert.equal(old?.stopAt, 0.62);
  assert.equal(us(again?.offset ?? 0), 200_000);
  assert.equal(applier.count('music'), 1);
});

void test('a track stopped 5 ms into its reseek fade-in fades from the level it has reached, its fade-in ramp dropped, so it never swells back for 0.5 s', async () => {
  const { page, context, applier, plan } = await band();
  applier.music(plan(tune, -0.5, -0.5));
  page.frame(1600);
  applier.reseek(plan(tune, -0.5, -0.45));
  page.frame(1605);
  const again = context.started[1];
  gainOf(again).gain.value = 0.25;
  applier.stop();
  assert.deepEqual(
    gainOf(again).gain.events.map((e) => [e.type, e.value, us(e.time)]),
    [
      ['set', 0, 600_000],
      ['set', 0.25, 605_000],
      ['target', 0, 605_000],
      ['set', 0.25 * Math.exp(-6), 1_085_000],
      ['linear', 0, 1_105_000],
    ],
  );
  assert.equal(us(again?.stopAt ?? 0), 1_105_000);
});

void test('a track planned for a heard time already past (the latency gap) starts at currentTime further in by what it missed at its rate', async () => {
  const { context, applier, plan } = await band();
  applier.music(plan(tune, -1, -0.7, 1.5));
  const [source] = context.started;
  assert.equal(source?.startAt, 0.5);
  assert.equal(us(source?.offset ?? 0), us(0.1 + 0.3 * 1.5 + 0.2 * 1.5));
  assert.deepEqual(gainOf(source).gain.events, [
    { type: 'set', value: 0, time: 0.5, timeConstant: 0 },
    { type: 'linear', value: 1, time: 0.505, timeConstant: 0 },
  ]);
});

void test('stop (Again) fades the track as a track change does and forgets it, so the next run plans the same cue anew', async () => {
  const { context, applier, plan } = await band();
  applier.music(plan(tune, -0.5, -0.5));
  applier.stop();
  assert.equal(applier.music(plan(tune, -0.5, -0.5)), 'started');
  const [first, second] = context.started;
  assert.deepEqual([first?.stopAt, second?.stopAt], [1, null]);
});

void test('a reseek whose track is no longer decoded leaves no track, so the next music cue of that key starts it instead of keeping a voice fading out', async () => {
  const { context, applier, buffers, plan } = await band();
  applier.music(plan(tune, -0.5, -0.5));
  buffers.delete('tune');
  assert.equal(applier.reseek(plan(tune, -0.5, -0.5)), 'missing');
  buffers.set('tune', new FakeAudioBuffer(1, 2679 * 48, 48_000));
  assert.equal(applier.music(plan(tune, -0.5, -0.5)), 'started');
  assert.deepEqual(
    [
      context.started.length,
      context.started[0]?.stopAt,
      applier.count('music'),
    ],
    [2, 0.52, 1],
  );
});

void test('a finished music fade releases its handler while a reseek under the same key stays live', async () => {
  const { page, context, applier, plan } = await band();
  const first = plan(tune, -0.5, -0.5);
  applier.music(first);
  page.frame(1600);
  applier.reseek(first);
  page.frame(1630);
  assert.equal(context.finish(), 1);
  assert.equal(context.started[0]?.onended, null);
  assert.equal(applier.count('music'), 1);
  assert.equal(applier.music(first), 'kept');
  applier.music(null);
  page.frame(2150);
  assert.equal(context.finish(), 1);
  assert.equal(context.started[1]?.onended, null);
  assert.equal(applier.count('music'), 0);
  assert.equal(applier.music(first), 'started');
});

void test('a source ending before its next music cue lets that same cue restart the track', async () => {
  const { page, context, applier, plan } = await band();
  const first = plan(tune, -0.5, -0.5);
  assert.equal(applier.music(first), 'started');
  context.started[0]?.stop(context.currentTime);
  page.frame(1510);
  assert.equal(context.finish(), 1);
  assert.equal(applier.music(first), 'started');
  assert.equal(context.started.length, 2);
});

void test('a music mute drains the current track and its outgoing loop without touching a pending kick', async () => {
  const { mixer, page, context, applier, plan } = await band();
  mixer.latencyS = 416 / context.sampleRate;
  applier.music(plan(tune, -0.5, -0.5));
  page.frame(1550);
  applier.music(plan(other, -0.45, -0.45));
  page.frame(1580);
  applier.play(voice('kick', 0.9, { sound: 'tune' }));
  applier.hushTracks();
  page.frame(1582);
  applier.hushTracks();
  assert.deepEqual(
    context.started.map((s) => s.stopAt),
    [0.585 + mixer.latencyS, 0.585 + mixer.latencyS, null],
  );
  for (const song of context.started.slice(0, 2))
    assert.deepEqual(
      gainOf(song)
        .gain.events.slice(-2)
        .map((e) => [e.type, us(e.time), e.value]),
      [
        ['linear', 585_000, 0],
        ['linear', 593_667, 0],
      ],
    );
  page.frame(1610);
  assert.equal(context.finish(), 2);
  assert.deepEqual([applier.count('music'), applier.count('sfx')], [0, 1]);
});

void test('a brief music mute during a handoff releases the outgoing fade and keeps the new song and live attacks', async () => {
  const { page, context, audio } = await playingTrackRig();
  const next = voice('next', 0, { bus: 'music', loop: [0, 0.1] });
  assert.equal(audio.music(next), 'started');
  const [old, current] = context.started;
  const gain = gainOf(old).gain;
  page.frame(1040);
  // The fake records automation. Supply the level reached 20 ms into the old curve.
  const level = Math.exp(-0.02 / 0.08);
  gain.value = level;
  audio.mute('music', 'audible');
  audio.mute('sfx', 'muted');
  assert.equal(old?.stopAt, 0.52);
  audio.mute('sfx', 'audible');
  audio.mute('music', 'muted');
  const start = 0.04 + 256 / context.sampleRate;
  const end = start + 0.005;
  page.frame(1040 + (4864 * 1000) / context.sampleRate);
  audio.mute('music', 'audible');
  assert.equal(audio.play(voice('hit', 0)), 'started');
  assert.equal(audio.music(next), 'kept');
  assert.equal(old?.stopAt, end);
  assert.deepEqual(
    gain.events.slice(-2).map((event) => [event.time, event.value]),
    [
      [start, level],
      [end, 0],
    ],
  );
  assert.equal(context.finish(), 1);
  const hit = context.started[2];
  assert.deepEqual(context.live(), [current, hit]);
  assert.equal(hit?.startAt, context.currentTime);
  assert.deepEqual(gainOf(hit).gain.events, []);
  await audio.dispose();
});

for (const change of ['replacement', 'stop', 'reseek'] as const) {
  void test(`a ${change} while muted keeps the retired song at zero when the music bus opens again`, async () => {
    const { page, context, audio } = await playingTrackRig();
    const [old] = context.started;
    const bus = busOf(old).gain;
    audio.mute('music', 'muted');
    page.frame(1120);
    const next = voice('fresh', 0.3, { bus: 'music', loop: [0, 0.1] });
    if (change === 'stop') audio.stop();
    else if (change === 'replacement') audio.music(next);
    else audio.reseek({ ...next, whenS: context.currentTime });
    page.frame(1122);
    audio.mute('music', 'audible');
    const up = bus.events.at(-2);
    assert.equal(up?.value, 0);
    const quiet = 0.122 + 256 / context.sampleRate + 0.005;
    assert.equal(old?.stopAt, quiet);
    assert.equal(up?.time, quiet);
    assert.equal(bus.events.at(-1)?.value, 0.5);
    assert.equal(gainOf(old).gain.events.at(-1)?.value, 0);
    page.frame(1123);
    audio.mute('music', 'audible');
    assert.equal(bus.events.at(-2)?.time, quiet);
    page.frame(1150);
    assert.equal(context.finish(), 1);
    assert.equal(context.started.length, change === 'stop' ? 1 : 2);
    if (change !== 'stop') {
      const active = context.started[1];
      assert.equal(active?.startAt, change === 'replacement' ? 0.3 : 0.12);
      assert.equal(active?.stopAt, null);
    }
    await audio.dispose();
  });
}

void test('a fast mute reversal drains both old tracks without extending the first or silencing a replay of its key', async () => {
  const { page, context, audio } = await playingTrackRig();
  const song = voice('m', 0, { bus: 'music', loop: [0, 0.1] });
  audio.music({ ...song, key: 'middle' });
  page.frame(1490);
  audio.music(song);
  page.frame(1518);
  audio.mute('music', 'muted');
  page.frame(1520);
  audio.mute('music', 'audible');
  assert.equal(audio.play(voice('hoof', 0)), 'started');
  assert.equal(audio.play(voice('button', 0, { bus: 'ui' })), 'started');
  const quiet = 0.518 + 256 / context.sampleRate + 0.005;
  assert.deepEqual(
    context.started.map((source) => source.stopAt),
    [0.52, quiet, null, null, null],
  );
  for (const hit of context.started.slice(-2)) {
    assert.equal(hit.startAt, 0.52);
    assert.deepEqual(gainOf(hit).gain.events, []);
    assert.deepEqual(busOf(hit).gain.events, []);
  }
  page.frame(1540);
  assert.equal(context.finish(), 2);
  assert.equal(audio.music(song), 'kept');
  await audio.dispose();
});

void test('a menu interrupt during a track change releases both loops without extending a nearly finished fade', async () => {
  const { context, applier, page, plan, mixer } = await band();
  mixer.latencyS = 0.006;
  applier.music(plan(tune, -0.5, -0.5));
  page.frame(1550);
  applier.music(plan(other, -0.45, -0.45));
  page.frame(1580);
  applier.stop('pause');
  page.frame(1582);
  applier.stop('pause');
  assert.deepEqual(
    context.started.map((s) => us(s.stopAt ?? 0)),
    [591_000, 591_000],
  );
  for (const source of context.started)
    assert.deepEqual(
      gainOf(source)
        .gain.events.slice(-2)
        .map((e) => [e.type, us(e.time), e.value]),
      [
        ['linear', 585_000, 0],
        ['linear', 591_000, 0],
      ],
    );
});

void test('a reseek just before a scheduled beat silences the obsolete start and keeps the new first attack', async () => {
  const { applier, page, context, plan } = await band();
  applier.music(plan(tune, 0, -0.5));
  page.frame(1897);
  const next = applier.reseek(plan(tune, 0.03, -0.103));
  assert.equal(next, 'scheduled');
  const [first, replacement] = context.started;
  assert.deepEqual(
    [first?.startAt, first?.stopAt, first?.outputs.length],
    [0.9, 0.897, 0],
  );
  assert.equal(us(replacement?.startAt ?? 0), 930000);
  assert.deepEqual(gainOf(replacement).gain.events, []);
});
