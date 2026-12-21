import assert from 'node:assert/strict';
import test, { type TestContext } from 'node:test';
import { AudioEngine } from '../../../../packages/audio/src/index';
import {
  createBudget,
  DEVICE_BUDGETS,
  type GestureKind,
} from '../../../../packages/core/src/index';
import {
  FakeAudioContext,
  FakeFrames,
  FakeHaptics,
  FakeInput,
  FakeLifecycle,
} from '../../../../packages/testkit/src/index';
import { FuryAudio } from '../../src/audio/audio';
import { levelSounds } from '../../src/audio/stream';
import { createFury } from '../../src/sim/sim';
import { buttonRoom } from './sound-room';

const TITLE = '/audio/barn-burner.mp3';
const POP = '/audio/hay-bubble.mp3';

async function locked(t: TestContext, refusal: 'wait' | 'reject') {
  const requests: string[] = [];
  t.mock.method(globalThis, 'fetch', async (url: string) => {
    requests.push(url);
    return new Response(new Uint8Array(url === TITLE ? 42 * 48_000 : 192));
  });
  const frames = new FakeFrames();
  const context = new FakeAudioContext({ page: frames, refusal });
  const engine = new AudioEngine({
    createContext: () => context,
    budget: createBudget(DEVICE_BUDGETS.mobile),
    voices: { music: 2, sfx: 16, ui: 4 },
  });
  t.after(() => engine.dispose());
  const audio = new FuryAudio(engine, { frames, haptics: new FakeHaptics() });
  const input = new FakeInput();
  input.onGesture(engine.device.unlock);
  input.onGesture(audio.menu.gesture);
  const life = new FakeLifecycle();
  const leave = audio.menu.open(life);
  await audio.titleReady;
  await context.settle();
  assert.deepEqual(requests, [POP]);
  assert.deepEqual(audio.menu.status.get(), { music: 'tap', effects: 'tap' });
  const unlock = (kind: GestureKind) =>
    context.gesture(() => input.gesture(kind));
  return { frames, context, audio, engine, life, leave, unlock, requests };
}

for (const refusal of ['wait', 'reject'] as const) {
  void test(`a locked ${refusal} browser gives direct Play its click and complete level without fetching the menu theme`, async (t) => {
    const { context, frames, unlock, audio, engine, life, leave, requests } =
      await locked(t, refusal);
    const s = createFury({ seed: 11, tutorial: true });
    if (refusal === 'wait') {
      unlock('pointerdown');
      await context.settle();
      frames.frame();
      unlock('pointerup');
      await context.settle();
      frames.frame();
    }
    unlock('click');
    const ready = audio.prepareLevel(levelSounds(s));
    audio.menu.press();
    leave();
    frames.frame();
    await ready;
    await context.settle();
    assert.equal(frames.listening, 0);
    assert.equal(requests.includes(TITLE), false);
    assert.deepEqual(
      requests.slice().sort(),
      levelSounds(s)
        .map((id) => '/audio/' + id + '.mp3')
        .sort(),
    );
    assert.deepEqual(
      context.started.map((voice) => voice.loop),
      [false],
    );
    assert.equal(engine.sounds.buffer('barn-burner'), null);
    assert.equal(engine.sounds.buffer('farm')?.length, 192);
    audio.music.restart();
    audio.music.cue('farm', 1, 0);
    audio.music.begin();
    assert.equal(context.started.at(-1)?.loopEnd, 30);
    audio.music.cue(null, 1, 0);
    audio.pin([]);
    const back = audio.menu.open(life);
    await audio.titleReady;
    await context.settle();
    assert.equal(requests.filter((file) => file === TITLE).length, 1);
    assert.equal(context.started.at(-1)?.loopEnd, 42);
    back();
  });
}

void test('a first Controls gesture starts the blocked theme exactly once without a running frame pump', async (t) => {
  const { context, unlock, audio, life, leave, requests, frames } =
    await locked(t, 'wait');
  audio.setMix({ music: true, effects: false });
  unlock('touchend');
  audio.menu.press();
  await context.settle();
  await audio.titleReady;
  await context.settle();
  assert.deepEqual(requests, [POP, TITLE]);
  assert.deepEqual(
    context.started.map((voice) => voice.loopEnd),
    [42],
  );
  assert.deepEqual(audio.menu.status.get(), { music: 'on', effects: 'off' });
  life.emit('hidden');
  frames.ms += 500;
  life.emit('visible');
  await context.settle();
  assert.equal(context.live().filter((voice) => voice.loop).length, 1);
  assert.deepEqual(requests, [POP, TITLE]);
  leave();
  assert.equal(frames.listening, 0);
});

async function playingTitle(t: TestContext, refusal: 'reject' | 'wait') {
  const title = await locked(t, refusal);
  const { context, unlock, frames, audio } = title;
  unlock('keydown');
  await context.settle();
  frames.frame();
  await audio.titleReady;
  await context.settle();
  return title;
}

void test('a gesture off the buttons unlocks one title track and preserves the button recording', async (t) => {
  const { context, audio, leave, requests, frames } = await playingTitle(
    t,
    'reject',
  );
  assert.deepEqual(requests, [POP, TITLE]);
  assert.deepEqual(audio.menu.status.get(), { music: 'on', effects: 'on' });
  audio.menu.press();
  assert.deepEqual(
    context.started.map((voice) => voice.loop),
    [true, false],
  );
  leave();
  assert.equal(frames.listening, 0);
});

async function expectOneTheme(title: Awaited<ReturnType<typeof locked>>) {
  const { context, audio, requests, leave, frames } = title;
  await audio.titleReady;
  await context.settle();
  assert.deepEqual(requests, [POP, TITLE]);
  assert.equal(context.live().filter((voice) => voice.loop).length, 1);
  leave();
  assert.equal(frames.listening, 0);
}

void test('a title mute between a locked touch and its release prevents the pending tune until unmute', async (t) => {
  const title = await locked(t, 'reject');
  const { context, unlock, audio, requests, frames } = title;
  unlock('pointerup');
  await context.settle();
  audio.setMix({ music: false, effects: true });
  frames.frame();
  assert.deepEqual(requests, [POP]);
  assert.deepEqual(audio.menu.status.get(), { music: 'off', effects: 'on' });
  audio.setMix({ music: true, effects: true });
  await expectOneTheme(title);
});

void test('hiding a title between pointer and click leaves its tune for the next visible frame', async (t) => {
  const title = await locked(t, 'wait');
  const { context, unlock, life, requests, frames } = title;
  unlock('click');
  await context.settle();
  life.emit('hidden');
  frames.frame();
  assert.deepEqual(requests, [POP]);
  life.emit('visible');
  await context.settle();
  await expectOneTheme(title);
});

void test('a quick title mute releases the old hook before one fresh start and keeps the button sounds', async (t) => {
  const { context, audio, leave, requests, frames } = await playingTitle(
    t,
    'wait',
  );
  frames.ms += 32_000;
  const quiet = context.currentTime + 256 / context.sampleRate + 0.005;
  audio.setMix({ music: false, effects: true });
  audio.menu.press();
  frames.ms += (4864 * 1000) / context.sampleRate;
  audio.setMix({ music: true, effects: true });
  audio.menu.press();
  assert.deepEqual(
    context.live().map((voice) => voice.loop),
    [true, false],
  );
  assert.equal(context.finish(), 2);
  audio.menu.sync();
  assert.deepEqual(requests, [POP, TITLE]);
  assert.deepEqual(
    context.started.map((voice) => [voice.loop, voice.stopAt]),
    [
      [true, quiet],
      [false, null],
      [true, null],
      [false, null],
    ],
  );
  assert.equal(context.started[2]?.offset, 0);
  leave();
  assert.equal(context.started[2]?.stopAt, context.currentTime + 0.5);
});

void test('a quick title restore releases the hidden phrase before one visible hook', async (t) => {
  const title = await playingTitle(t, 'wait');
  const { context, life, frames } = title;
  frames.ms += 1200;
  const quiet = context.currentTime + 256 / context.sampleRate + 0.005;
  life.emit('hidden');
  frames.ms += 1;
  life.emit('pagehide');
  frames.ms += 100;
  life.emit('restored');
  life.emit('visible');
  await expectOneTheme(title);
  assert.equal(context.started[0]?.stopAt, quiet);
  assert.equal(context.started.length, 2);
});

for (const state of ['interrupted', 'suspended'] as const) {
  for (const action of ['play', 'mute'] as const) {
    void test(`a title ${action} before the ${state} event retires the frozen song and wakes only its button`, async (t) => {
      const { context, audio, frames, leave, unlock, engine } =
        await playingTitle(t, 'wait');
      frames.ms += 1200;
      const hook = context.started[0];
      context.interrupt(state);
      const frozen = context.currentTime;
      assert.equal(engine.device.state, 'running');
      if (action === 'mute') audio.setMix({ music: false, effects: true });
      audio.menu.press();
      if (action === 'play') leave();
      assert.equal(hook?.stopAt, frozen);
      assert.deepEqual(hook?.outputs, []);
      assert.equal(context.started.length, 1);
      await context.settle();
      frames.ms += 35;
      unlock('touchend');
      await context.settle();
      assert.deepEqual(
        context.live().map((voice) => voice.loop),
        [false],
      );
      if (action === 'mute') leave();
    });
  }

  void test(`a title hidden after the browser reports ${state} returns with one fresh hook`, async (t) => {
    const title = await playingTitle(t, 'wait');
    const { audio, context, life, frames, unlock } = title;
    audio.setMix({ music: true, effects: false });
    frames.ms += 1200;
    context.interrupt(state);
    await context.settle();
    const frozen = context.currentTime;
    life.emit('hidden');
    frames.ms += 30000;
    life.emit('visible');
    unlock('touchend');
    await expectOneTheme(title);
    assert.equal(context.started.length, 2);
    assert.equal(context.started[0]?.stopAt, frozen);
    assert.deepEqual(context.started[0]?.outputs, []);
    assert.equal(context.started[1]?.offset, 0);
  });
}

void test('Play during a long interruption leaves both the old song and the expired press silent on wake', async (t) => {
  const { context, audio, frames, leave, unlock } = await playingTitle(
    t,
    'wait',
  );
  frames.ms += 1200;
  context.interrupt();
  audio.menu.press();
  leave();
  await context.settle();
  frames.ms += 181;
  unlock('touchend');
  await context.settle();
  assert.equal(context.started.length, 1);
  assert.deepEqual(context.live(), []);
});

void test('a title hidden as rendering resumes before statechange gets its full short release', async (t) => {
  const title = await playingTitle(t, 'wait');
  const { context, life, frames } = title;
  frames.ms += 1200;
  context.interrupt();
  await context.settle();
  context.endInterruption();
  const quiet = context.currentTime + 256 / context.sampleRate + 0.005;
  life.emit('hidden');
  frames.ms += 100;
  life.emit('visible');
  await expectOneTheme(title);
  assert.equal(context.started[0]?.stopAt, quiet);
  assert.equal(context.started.length, 2);
});

void test('a short Sound mute releases the previous button before unmute gives one new answer', async (t) => {
  const { context, frames, audio } = await buttonRoom(t);
  const leave = audio.menu.open(new FakeLifecycle());
  audio.menu.press();
  frames.ms += (4864 * 1000) / context.sampleRate;
  const quiet = context.currentTime + 256 / context.sampleRate + 0.005;
  audio.setMix({ music: false, effects: false });
  audio.menu.press();
  frames.ms += (4864 * 1000) / context.sampleRate;
  audio.setMix({ music: false, effects: true });
  audio.menu.press();
  assert.deepEqual(
    context.started.map((voice) => voice.stopAt),
    [quiet, null],
  );
  assert.deepEqual(
    context.live().map((voice) => voice.startAt),
    [context.currentTime],
  );
  leave();
});

void test('a Sound mute during two waking buttons fades the first and cancels the second before it starts', async (t) => {
  const { context, engine, frames, audio } = await buttonRoom(t);
  const held = engine.device.suspend();
  context.gesture(() => audio.menu.press());
  frames.ms += 37;
  context.gesture(() => audio.menu.press());
  await held;
  await context.settle();
  frames.ms += 8;
  const mute = context.currentTime;
  audio.setMix({ music: false, effects: false });
  frames.ms += 56;
  audio.setMix({ music: false, effects: true });
  audio.menu.sync();
  assert.deepEqual(
    context.started.map((voice) => voice.stopAt),
    [mute + 256 / context.sampleRate + 0.005, mute],
  );
  assert.equal(context.live().length, 0);
});
