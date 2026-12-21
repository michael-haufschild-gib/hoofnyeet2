import assert from 'node:assert/strict';
import test from 'node:test';
import { FakeAudioBuffer, gainOf, mixing, us, voice } from './support/rig.ts';

/** A rig with a 0.1 s kick and a 1 s loop decoded, its context at 0.5 s. */
async function playing(caps?: Parameters<typeof mixing>[0]) {
  const r = await mixing(caps);
  r.buffers.set('kick', new FakeAudioBuffer(1, 4800, 48_000));
  r.buffers.set('loop', new FakeAudioBuffer(1, 48_000, 48_000));
  r.page.frame(1500);
  return r;
}

void test('a plan applied twice with the same key plays once, and its key stays held until 2 s after it started, so a cue planned on two ticks sounds once', async () => {
  const { page, context, applier } = await playing();
  assert.equal(applier.play(voice('kill@30#0', 0.6)), 'scheduled');
  assert.equal(applier.play(voice('kill@30#0', 0.6)), 'kept');
  page.frame(1800);
  context.finish();
  assert.equal(applier.play(voice('kill@30#0', 0.6)), 'kept');
  page.frame(3550);
  assert.equal(applier.play(voice('kill@30#0', 2.55)), 'kept');
  page.frame(3700);
  assert.equal(applier.play(voice('kill@30#0', 2.7)), 'started');
  assert.deepEqual(
    context.started.map((s) => s.startAt),
    [0.6, 2.7],
  );
});

void test('a one-shot planned for a time already heard (a tap answered) starts at currentTime from its offset, never seeking into its attack', async () => {
  const { context, applier } = await playing();
  assert.equal(applier.play(voice('tap', 0.45, { offsetS: 0.01 })), 'started');
  const [source] = context.started;
  assert.deepEqual([source?.startAt, source?.offset], [0.5, 0.01]);
});

void test('a looping voice planned for a time already past starts at currentTime as far in as it would be by now, wrapped into its loop', async () => {
  const { context, applier } = await playing();
  applier.play(
    voice('wind', 0.42, { sound: 'loop', rate: 2, loop: [0.05, 0.15] }),
  );
  const [source] = context.started;
  assert.equal(source?.startAt, 0.5);
  assert.equal(us(source?.offset ?? 0), 60_000);
  assert.deepEqual(
    [
      source?.loop,
      source?.loopStart,
      source?.loopEnd,
      source?.playbackRate.value,
    ],
    [true, 0.05, 0.15, 2],
  );
});

void test('cancel (a rebase, a death) stops every voice not started yet before it sounds and forgets its key, while voices already sounding play on', async () => {
  const { context, applier } = await playing();
  applier.play(voice('now', 0.5));
  applier.play(voice('soon', 0.8));
  applier.ahead([voice('arrive#4', 0.9, { cue: 'arrive' })]);
  assert.equal(applier.cancel(), 2);
  const [now, soon, arrive] = context.started;
  assert.deepEqual(
    [now?.stopAt, soon?.stopAt, arrive?.stopAt],
    [null, 0.5, 0.5],
  );
  assert.deepEqual(context.live(), [now]);
  assert.deepEqual([soon?.outputs, gainOf(now).outputs.length], [[], 1]);
  assert.equal(applier.play(voice('soon', 0.85)), 'scheduled');
  assert.equal(applier.count('sfx'), 2);
});

void test('stop (Again) fades sounding voices out over 5 ms, stops scheduled ones before they sound and forgets every key, so the next run plays the same keys', async () => {
  const { context, applier } = await playing();
  applier.play(voice('kick@0#0', 0.5, { gain: 0.8 }));
  applier.play(voice('kick@6#0', 0.7));
  applier.stop();
  const [sounding, scheduled] = context.started;
  assert.deepEqual(gainOf(sounding).gain.events, [
    { type: 'set', value: 0.8, time: 0.5, timeConstant: 0 },
    { type: 'linear', value: 0, time: 0.505, timeConstant: 0 },
  ]);
  assert.deepEqual([sounding?.stopAt, scheduled?.stopAt], [0.505, 0.5]);
  assert.equal(applier.count('sfx'), 0);
  assert.equal(applier.play(voice('kick@0#0', 0.6)), 'scheduled');
  assert.equal(applier.play(voice('kick@6#0', 0.7)), 'scheduled');
});

void test('ahead stops before it starts an ahead voice whose key left the list (the attacker was killed) and keeps the rest, one voice per key', async () => {
  const { page, context, applier } = await playing();
  const a = voice('arrive#4', 0.55, { cue: 'arrive' });
  const b = voice('arrive#5', 0.6, { cue: 'arrive' });
  applier.ahead([a, b]);
  page.frame(1560);
  applier.ahead([b]);
  applier.ahead([b, voice('arrive#6', 0.65, { cue: 'arrive' })]);
  const [first, second, third] = context.started;
  assert.deepEqual(
    [first?.stopAt, second?.stopAt, third?.stopAt, context.started.length],
    [null, null, null, 3],
  );
  applier.ahead([voice('arrive#6', 0.65, { cue: 'arrive' })]);
  assert.deepEqual([second?.stopAt, third?.stopAt], [0.56, null]);
  assert.deepEqual(context.live(), [first, third]);
});

void test('an empty plan cancels future arrivals once, then a solo track needs no clock reads across 1,200 empty ticks', async (t) => {
  const { page, context, applier } = await playing();
  applier.music(
    voice('song', 0.5, { bus: 'music', sound: 'loop', loop: [0, 1] }),
  );
  const [song] = context.started;
  // Ended hits still hold their keys under a covered report.
  for (let volley = 0; volley < 6; volley++) {
    for (let i = 0; i < 4; i++)
      assert.equal(applier.play(voice('hit' + volley + i, 0)), 'started');
    page.frame(page.ms + 125);
    assert.equal(context.finish(), 4);
  }
  applier.ahead([voice('due', 1.25), voice('future', 1.33, { duck: 'big' })]);
  assert.equal(applier.play(voice('event', 1.32)), 'scheduled');
  applier.ahead([]);
  assert.deepEqual(
    context.started.slice(-3).map((source) => source.stopAt),
    [null, 1.25, null],
  );
  assert.equal(applier.cancel(), 1);
  page.frame(page.ms + 125);
  context.finish();
  assert.deepEqual(context.live(), [song]);

  const start = page.ms;
  const reads = t.mock.method(page, 'now');
  for (let tick = 1; tick <= 1200; tick++) {
    page.frame(start + (tick * 1000) / 120);
    applier.ahead([]);
  }
  assert.equal(reads.mock.callCount(), 0);
  reads.mock.restore();
  const now = context.currentTime;
  applier.ahead([voice('future', now + 0.07)]);
  assert.equal(context.started.at(-1)?.startAt, now + 0.07);
  applier.ahead([]);
  assert.equal(context.started.at(-1)?.stopAt, now);
  assert.deepEqual(context.live(), [song]);
});

void test('a full bus lets a voice steal the oldest of the lowest priority below its own, faded over 5 ms, and refuses one that outranks nothing', async () => {
  const { page, context, applier } = await playing({ music: 1, sfx: 3, ui: 1 });
  applier.play(voice('a', 0.5, { cue: 'a', priority: 1 }));
  page.frame(1510);
  applier.play(voice('b', 0.51, { cue: 'b', priority: 0 }));
  page.frame(1520);
  applier.play(voice('c', 0.52, { cue: 'c', priority: 0 }));
  assert.equal(
    applier.play(voice('d', 0.52, { cue: 'd', priority: 0 })),
    'capped',
  );
  assert.equal(
    applier.play(voice('e', 0.52, { cue: 'e', priority: 2 })),
    'started',
  );
  const [a, b, c, e] = context.started;
  assert.deepEqual(
    [a?.stopAt, b?.stopAt, c?.stopAt, e?.stopAt],
    [null, 0.525, null, null],
  );
  assert.deepEqual(gainOf(b).gain.events.at(-1), {
    type: 'linear',
    value: 0,
    time: 0.525,
    timeConstant: 0,
  });
  assert.equal(
    applier.play(voice('f', 0.52, { cue: 'f', priority: 1 })),
    'started',
  );
  assert.deepEqual([c?.stopAt, applier.count('sfx')], [0.525, 3]);
  assert.equal(
    applier.play(voice('g', 0.52, { cue: 'g', priority: 1 })),
    'capped',
  );
});

void test('a voice that steals one not started yet stops it before it sounds, and one stolen on another bus is never taken', async () => {
  const { context, applier } = await playing({ music: 1, sfx: 1, ui: 1 });
  applier.play(voice('later', 0.9, { priority: 0 }));
  applier.play(voice('menu', 0.5, { bus: 'ui', priority: 0 }));
  assert.equal(applier.play(voice('hit', 0.5, { priority: 3 })), 'started');
  const [later, menu] = context.started;
  assert.deepEqual(
    [later?.stopAt, later?.outputs, menu?.stopAt],
    [0.5, [], null],
  );
  assert.deepEqual([applier.count('sfx'), applier.count('ui')], [1, 1]);
});

void test('a cue at its max steals its own oldest voice, whatever its priority, and leaves other cues alone', async () => {
  const { page, context, applier } = await playing();
  applier.play(voice('coin#1', 0.5, { cue: 'coin', max: 2 }));
  applier.play(voice('kick#1', 0.5));
  page.frame(1510);
  applier.play(voice('coin#2', 0.51, { cue: 'coin', max: 2 }));
  page.frame(1520);
  assert.equal(
    applier.play(voice('coin#3', 0.52, { cue: 'coin', max: 2 })),
    'started',
  );
  const [coin1, kick, coin2] = context.started;
  assert.deepEqual(
    [coin1?.stopAt, kick?.stopAt, coin2?.stopAt],
    [0.525, null, null],
  );
  assert.equal(applier.count('sfx'), 3);
});

void test('a cue retriggered inside its gap is dropped, one after it plays, and a cancelled voice holds no gap against its own replan', async () => {
  const { page, applier } = await playing();
  applier.play(voice('kick#1', 0.5, { gapS: 0.05 }));
  page.frame(1530);
  assert.equal(applier.play(voice('kick#2', 0.53, { gapS: 0.05 })), 'gap');
  page.frame(1560);
  assert.equal(applier.play(voice('kick#3', 0.56, { gapS: 0.05 })), 'started');
  applier.play(voice('kick#4', 0.9, { gapS: 0.05 }));
  applier.cancel();
  assert.equal(
    applier.play(voice('kick#4', 0.92, { gapS: 0.05 })),
    'scheduled',
  );
});

void test('a cue planned inside its gap of a voice of its cue still scheduled is dropped: of two ahead cues 30 ms apart only the first is scheduled', async () => {
  const { context, applier } = await playing();
  applier.ahead([
    voice('arrive#1', 0.6, { cue: 'arrive', gapS: 0.05 }),
    voice('arrive#2', 0.63, { cue: 'arrive', gapS: 0.05 }),
  ]);
  assert.deepEqual(
    context.started.map((s) => s.startAt),
    [0.6],
  );
  assert.equal(applier.play(voice('kick#1', 0.8, { gapS: 0.05 })), 'scheduled');
  assert.equal(applier.play(voice('kick#2', 0.77, { gapS: 0.05 })), 'gap');
  assert.equal(applier.count('sfx'), 2);
});

void test('a voice that ends is disconnected, source and gain, and frees its place on the bus', async () => {
  const { page, context, applier } = await playing();
  applier.play(voice('kick#1', 0.5));
  const [source] = context.started;
  const gain = gainOf(source);
  page.frame(1600);
  assert.equal(context.finish(), 1);
  assert.deepEqual(
    [source?.outputs, gain.outputs, applier.count('sfx')],
    [[], [], 0],
  );
});

void test('a plan whose sound is not decoded is missing and holds no key, so it plays once its buffer is there', async () => {
  const { context, applier, buffers } = await playing();
  assert.equal(applier.play(voice('boom', 0.6, { sound: 'boom' })), 'missing');
  buffers.set('boom', new FakeAudioBuffer(1, 480, 48_000));
  assert.equal(
    applier.play(voice('boom', 0.6, { sound: 'boom' })),
    'scheduled',
  );
  assert.equal(context.started.length, 1);
});

void test('with a 10 ms chain latency a scheduled voice starts 10 ms before its time, a late loop seeks counting it, and a tap still starts now from its offset', async () => {
  const { context, mixer, applier } = await playing();
  mixer.latencyS = 0.01;
  assert.equal(applier.play(voice('later', 0.6)), 'scheduled');
  assert.equal(applier.play(voice('edge', 0.505)), 'started');
  assert.equal(applier.play(voice('tap', 0.45)), 'started');
  applier.play(voice('wind', 0.5, { sound: 'loop', loop: [0, 1] }));
  const [later, edge, tap, wind] = context.started;
  assert.deepEqual(
    [later?.startAt, edge?.startAt, tap?.startAt, tap?.offset, wind?.startAt],
    [0.59, 0.5, 0.5, 0, 0.5],
  );
  assert.deepEqual([us(edge?.offset ?? 0), us(wind?.offset ?? 0)], [0, 10_000]);
});

void test('an immediate kick takes the last coin slot before its attack while the previous coin still fades', async () => {
  const { page, context, applier, mixer } = await playing({
    music: 1,
    sfx: 3,
    ui: 1,
  });
  mixer.latencyS = 416 / context.sampleRate;
  const coin = (key: string) =>
    voice(key, 0, { cue: 'coin', priority: 0, gapS: 0.042, max: 1 });
  assert.equal(applier.play(coin('first')), 'started');
  applier.play(voice('blast', 0, { cue: 'blast' }));
  applier.ahead([voice('approaching', 0.7, { cue: 'step', priority: 0 })]);
  page.frame(1550);
  applier.play(coin('second'));
  assert.equal(applier.play(voice('heel', 0, { priority: 3 })), 'started');
  const [old, , step, lost, hit] = context.started;
  assert.deepEqual(
    [lost?.stopAt, lost?.outputs.length, hit?.startAt, step?.stopAt],
    [0.55, 0, 0.55, null],
  );
  assert.equal(lost?.startAt, 0.55 + 128 / context.sampleRate);
  assert.equal(old?.stopAt, 0.555 + mixer.latencyS);
  assert.equal(gainOf(old).gain.events[1]?.time, 0.555);
  assert.equal(applier.count('sfx'), 3);
});

void test('a last-slot effect that survives its quantum keeps its full attack and releases over five milliseconds', async () => {
  const { page, context, applier } = await playing({ music: 1, sfx: 2, ui: 1 });
  applier.play(voice('blast', 0, { cue: 'blast' }));
  const coin = voice('coin', 0, {
    cue: 'coin',
    priority: 0,
    gapS: 0.042,
    gain: 0.5,
  });
  assert.equal(applier.play(coin), 'scheduled');
  const effect = context.started[1];
  assert.deepEqual(
    [
      effect?.startAt,
      effect?.offset,
      gainOf(effect).gain.value,
      gainOf(effect).gain.events,
    ],
    [0.5 + 128 / context.sampleRate, 0, 0.5, []],
  );
  page.frame(1510);
  applier.play(voice('heel', 0, { priority: 3 }));
  assert.equal(effect?.stopAt, 0.515);
  assert.deepEqual(gainOf(effect).gain.events.at(-1), {
    type: 'linear',
    value: 0,
    time: 0.515,
    timeConstant: 0,
  });
});

void test('the single-voice latency probe starts at sample zero without a block of artificial delay', async () => {
  const { applier, context, buffers } = await mixing({
    music: 0,
    sfx: 1,
    ui: 0,
  });
  buffers.set('kick', new FakeAudioBuffer(1, 4800, 48_000));
  assert.equal(applier.play(voice('probe', 0, { priority: 0 })), 'started');
  assert.equal(context.started[0]?.startAt, 0);
});

void test('a crowded effect keeps its time if waiting would reverse a scheduled arrival or narrow its cue gap', async () => {
  for (const [cue, when] of [
    ['step', 0.501],
    ['coin', 0.543],
  ] as const) {
    const { applier, context } = await playing({ music: 1, sfx: 2, ui: 1 });
    applier.ahead([voice('due', when, { cue, priority: 0 })]);
    const coin = voice('now', 0, { cue: 'coin', priority: 0, gapS: 0.042 });
    assert.equal(applier.play(coin), 'started');
    assert.deepEqual(
      context.started.map((source) => source.startAt),
      [when, 0.5],
    );
  }
});
