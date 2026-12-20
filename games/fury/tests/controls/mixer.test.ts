import assert from 'node:assert/strict';
import test from 'node:test';
import { AudioEngine } from '../../../../packages/audio/src/index';
import {
  createBudget,
  DEVICE_BUDGETS,
} from '../../../../packages/core/src/index';
import {
  FakeAudioContext,
  FakeFrames,
  FakeHaptics,
  FakeLifecycle,
  type FakeAudioOptions,
} from '../../../../packages/testkit/src/index';
import { FuryAudio } from '../../src/audio/audio';

const BOTH = { music: true, effects: true };

async function stage(options: Partial<FakeAudioOptions> = {}) {
  const frames = new FakeFrames(9000);
  const context = new FakeAudioContext({ page: frames, ...options });
  const engine = new AudioEngine({
    createContext: () => context,
    budget: createBudget(DEVICE_BUDGETS.mobile),
    voices: { music: 2, sfx: 16, ui: 4 },
  });
  const life = new FakeLifecycle();
  const audio = new FuryAudio(engine, { frames, haptics: new FakeHaptics() });
  await engine.sounds.decode(
    'barn-burner',
    new Uint8Array(42 * context.sampleRate),
    {
      use: 'music',
      group: 'fury:track:barn-burner',
    },
  );
  await engine.sounds.decode('hay-bubble', new Uint8Array(24000), {
    use: 'effect',
    group: 'fury:effect:hay-bubble',
  });
  await context.settle();
  const { menu } = audio;
  const { device } = engine;
  return { frames, context, engine, device, life, audio, menu };
}

for (const refusal of ['reject', 'wait'] as const) {
  void test(`a browser set to ${refusal} before activation shows two tap prompts then one title theme and one click`, async () => {
    const { audio, context, device, life, menu } = await stage({ refusal });
    audio.setMix(BOTH);
    const leave = menu.open(life);
    await context.settle();
    assert.deepEqual(menu.status.get(), { music: 'tap', effects: 'tap' });
    assert.equal(context.started.length, 0);
    context.gesture(() => {
      device.unlock('touchend');
      menu.press();
    });
    await context.settle();
    assert.deepEqual(menu.status.get(), { music: 'on', effects: 'on' });
    assert.deepEqual(
      context
        .live()
        .map((s) => s.loop)
        .sort((a, b) => Number(a) - Number(b)),
      [false, true],
    );
    device.unlock('click');
    audio.setMix(BOTH);
    await context.settle();
    assert.equal(context.started.length, 2);
    leave();
    assert.equal(context.started.find((s) => s.loop)?.stopAt, 0.5);
  });
}

void test('an allowed title starts at the hook, loops for 42 seconds and never doubles up on tab restore', async () => {
  const { audio, context, life, menu, frames } = await stage({
    autoplay: 'allowed',
  });
  audio.setMix(BOTH);
  const leave = menu.open(life);
  await context.settle();
  const theme = context.started[0];
  assert.deepEqual(
    [theme?.loop, theme?.loopStart, theme?.loopEnd, theme?.offset],
    [true, 0, 42, 0],
  );
  frames.ms += 12000;
  life.emit('hidden');
  life.emit('pagehide');
  frames.ms += 18000;
  assert.equal(context.live().length, 0);
  life.emit('restored');
  life.emit('visible');
  await context.settle();
  assert.equal(context.started.length, 2);
  assert.equal(context.live().length, 1);
  leave();
  life.emit('hidden');
  life.emit('visible');
  frames.ms += 500;
  assert.equal(context.live().length, 0);
  assert.equal(context.started.length, 2);
});

void test('saved channel choices survive activation, a browser interruption and a new mix from another tab', async () => {
  const { audio, context, device, life, menu, frames } = await stage();
  audio.setMix({ music: false, effects: true });
  const leave = menu.open(life);
  assert.deepEqual(menu.status.get(), { music: 'off', effects: 'tap' });
  context.gesture(() => device.unlock('keydown'));
  await context.settle();
  assert.deepEqual(menu.status.get(), { music: 'off', effects: 'on' });
  menu.press();
  assert.deepEqual(
    context.live().map((s) => s.loop),
    [false],
  );
  frames.ms += 1000;
  assert.equal(context.finish(), 1);
  audio.setMix({ music: true, effects: false });
  await context.settle();
  menu.press();
  assert.deepEqual(
    context.live().map((s) => s.loop),
    [true],
  );
  context.interrupt();
  await context.settle();
  assert.deepEqual(menu.status.get(), { music: 'tap', effects: 'off' });
  context.endInterruption();
  await context.settle();
  assert.deepEqual(menu.status.get(), { music: 'on', effects: 'off' });
  assert.equal(context.started.length, 2);
  audio.setMix({ music: false, effects: false });
  menu.press();
  frames.ms += 500;
  assert.equal(context.live().length, 0);
  leave();
});

void test('a blocked click expires before a later gesture and closing the device retires both mixer lights', async () => {
  const { audio, menu, device, context, life, frames } = await stage();
  audio.setMix(BOTH);
  const leave = menu.open(life);
  menu.press();
  frames.ms += 1000;
  context.gesture(() => device.unlock('pointerup'));
  await context.settle();
  assert.deepEqual(
    context.live().map((s) => s.loop),
    [true],
  );
  await device.close();
  assert.deepEqual(menu.status.get(), {
    music: 'unavailable',
    effects: 'unavailable',
  });
  leave();
});

async function playing(elapsedMs: number) {
  const setup = await stage({ autoplay: 'allowed' });
  setup.audio.setMix(BOTH);
  setup.audio.music.cue('barn-burner', 1, 0);
  setup.audio.music.begin();
  setup.frames.ms += elapsedMs;
  return setup;
}

void test('a paused menu click leaves the fight silent and the first resumed frame starts the loop on the held beat', async () => {
  const { audio, context, device, menu, frames } = await playing(12200);
  audio.music.follow(12.2);
  const silentAt = context.currentTime + 256 / context.sampleRate + 0.005;
  const paused = device.suspend();
  context.gesture(() => menu.press());
  assert.equal(context.started[0]?.stopAt, silentAt);
  await paused;
  await context.settle();
  frames.ms += 600;
  assert.equal(context.live().length, 0);
  menu.press();
  assert.deepEqual(
    context.live().map((s) => s.loop),
    [false],
  );
  assert.equal(context.started.filter((s) => !s.loop).length, 2);
  frames.ms += 3000;
  audio.music.follow(12.2);
  assert.deepEqual(
    context.live().map((s) => s.loop),
    [true],
  );
  assert.equal(Math.round((context.started.at(-1)?.offset ?? 0) * 100), 1220);
});

void test('leaving a paused fight with both channels muted still lets one music gesture start the theme alone', async () => {
  const { audio, menu, device, context, life } = await stage();
  audio.setMix({ music: false, effects: false });
  context.gesture(() => device.unlock('click'));
  await context.settle();
  await device.suspend();
  const leave = menu.open(life);
  await context.settle();
  assert.deepEqual(menu.status.get(), { music: 'off', effects: 'off' });
  context.gesture(() => {
    device.unlock('pointerdown');
    audio.setMix({ music: true, effects: false });
    menu.press();
  });
  await context.settle();
  assert.deepEqual(menu.status.get(), { music: 'on', effects: 'off' });
  assert.deepEqual(
    context.live().map((s) => s.loop),
    [true],
  );
  leave();
});

for (const late of ['download', 'decode'] as const) {
  void test(`Play during the title ${late} keeps only the fight tracks, and Quit plays a fresh theme`, async (t) => {
    const { context, engine, life, menu, audio } = await stage({
      autoplay: 'allowed',
    });
    const { sounds } = engine;
    sounds.release('fury:track:barn-burner');
    for (const id of ['farm', 'boss-act1'])
      await sounds.decode(id, new Uint8Array(30 * context.sampleRate), {
        group: `fury:track:${id}`,
        use: 'music',
      });
    let started = false;
    const launch = (when: 'download' | 'decode') => {
      if (when !== late || started) return;
      started = true;
      leave();
      audio.pin(['farm', 'boss-act1']);
    };
    t.mock.method(globalThis, 'fetch', async () => {
      await Promise.resolve();
      launch('download');
      return new Response(new Uint8Array(42 * context.sampleRate));
    });
    const decode = context.decodeAudioData.bind(context);
    const decodes: number[] = [];
    context.decodeAudioData = (bytes) => {
      decodes.push(bytes.byteLength);
      launch('decode');
      return decode(bytes);
    };
    const leave = menu.open(life);
    await audio.load(['barn-burner']);
    assert.equal(sounds.buffer('barn-burner')?.duration ?? 0, 0);
    assert.deepEqual(
      decodes,
      late === 'download' ? [] : [42 * context.sampleRate],
    );
    assert.equal(sounds.buffer('farm')?.duration, 30);
    assert.equal(sounds.buffer('boss-act1')?.duration, 30);
    assert.equal(audio.failures.size, 0);
    const quit = menu.open(life);
    await audio.load(['barn-burner']);
    await context.settle();
    assert.equal(sounds.buffer('barn-burner')?.duration, 42);
    assert.equal(menu.status.get().music, 'on');
    assert.equal(context.live().filter((node) => node.loop).length, 1);
    quit();
  });
}

void test('Quit during the original title download reclaims it after Play and starts one theme', async (t) => {
  const { audio, menu, engine, context, life } = await stage({
    autoplay: 'allowed',
  });
  engine.sounds.release('fury:track:barn-burner');
  const fetch = t.mock.method(
    globalThis,
    'fetch',
    async () => new Response(new Uint8Array(42 * context.sampleRate)),
  );
  const leave = menu.open(life);
  leave();
  audio.pin(['farm']);
  audio.pin([]);
  const quit = menu.open(life);
  await audio.titleReady;
  await context.settle();
  assert.equal(fetch.mock.callCount(), 1);
  assert.equal(menu.status.get().music, 'on');
  assert.equal(context.started.filter((node) => node.loop).length, 1);
  quit();
});

void test('Pause and Flee while the device wakes give two separate clicks and one title theme across repeated syncs', async () => {
  const { menu, device, context, life, frames } = await stage({
    autoplay: 'allowed',
  });
  const paused = device.suspend();
  context.gesture(() => menu.press());
  frames.ms += 37;
  context.gesture(() => menu.press());
  const leave = menu.open(life);
  await paused;
  await context.settle();
  menu.sync();
  menu.sync();
  const clicks = context.started.filter((node) => !node.loop);
  assert.deepEqual(
    clicks.map((node) => node.playbackRate.value),
    [1.125, 1.125],
  );
  const [first = 0, second = 0] = clicks.map((node) => node.startAt ?? 0);
  assert.equal(Math.round((second - first) * 1000), 35);
  assert.equal(context.live().filter((node) => node.loop).length, 1);
  leave();
});

void test('a late Flee has no Pause echo and a muted pair stays quiet after the next wake', async () => {
  const { menu, device, context, audio, frames } = await stage({
    autoplay: 'allowed',
  });
  const paused = device.suspend();
  context.gesture(() => menu.press());
  frames.ms += 181;
  context.gesture(() => menu.press());
  await paused;
  await context.settle();
  assert.equal(context.started.length, 1);
  const held = device.suspend();
  context.gesture(() => menu.press());
  context.gesture(() => menu.press());
  audio.setMix({ music: true, effects: false });
  await held;
  await context.settle();
  audio.setMix(BOTH);
  menu.sync();
  assert.equal(context.started.length, 1);
});

void test('after device suspension a menu button wakes only its pop and no retiring or held music returns', async () => {
  const { audio, engine, context, device, menu, frames } = await playing(3000);
  audio.music.hold();
  audio.music.follow(3);
  frames.ms += 10;
  assert.deepEqual(
    context.live().map((s) => s.loop),
    [true, true],
  );
  await device.suspend();
  frames.ms += 15000;
  context.gesture(() => menu.press());
  await context.settle();
  assert.deepEqual(
    context.live().map((s) => s.loop),
    [false],
  );
  assert.deepEqual(
    context.started.slice(0, 2).map((s) => s.outputs.length),
    [0, 0],
  );
  assert.equal(engine.device.state, 'running');
});
