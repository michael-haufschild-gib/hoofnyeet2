import assert from 'node:assert/strict';
import test, { type TestContext } from 'node:test';
import { setImmediate } from 'node:timers/promises';
import { FakeLifecycle } from '../../../../packages/testkit/src/index';
import { buttonRoom } from '../opening/sound-room';

async function breakRoom(t: TestContext) {
  t.after(() => t.mock.timers.reset());
  const { engine, context, frames, audio } = await buttonRoom(t);
  const { menu } = audio;
  const { device } = engine;
  const life = new FakeLifecycle();
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const advance = async (ms: number) => {
    frames.ms += ms;
    t.mock.timers.tick(ms);
    // Let Web Audio's state changes settle without a mocked setTimeout.
    await setImmediate();
  };
  return { device, context, menu, life, advance };
}

void test('a pause drains the second queued button before sleeping and another click wakes on its gesture', async (t) => {
  const { device, context, menu, life, advance } = await breakRoom(t);
  const held = device.suspend();
  context.gesture(() => menu.press());
  context.gesture(() => menu.press());
  const leave = menu.duringPause(life, () => true);
  await held;
  await setImmediate();
  assert.equal(context.started.length, 2);
  // A fast page timer cannot shorten the 480 ms recording at 1.125x.
  t.mock.timers.tick(500);
  assert.equal(device.state, 'running');
  await advance(430);
  assert.equal(context.live().length, 1);
  await advance(40);
  assert.equal(device.state, 'suspended');
  assert.equal(context.state, 'running');
  assert.deepEqual(
    context.started.map((v) => v.stopAt),
    [null, null],
  );
  await advance(60);
  assert.equal(context.state, 'suspended');
  context.gesture(() => menu.press());
  await setImmediate();
  assert.equal(context.live().length, 1);
  await advance(450);
  await advance(60);
  assert.equal(context.state, 'suspended');
  assert.equal(context.started.length, 3);
  leave();
});

void test('a second hide during the pause pop releases it immediately and a visible return stays asleep', async (t) => {
  const { device, context, menu, life, advance } = await breakRoom(t);
  menu.press();
  const leave = menu.duringPause(life, () => true);
  await advance(20);
  life.emit('hidden');
  life.emit('pagehide');
  menu.press();
  assert.equal(device.state, 'suspended');
  await advance(60);
  assert.equal(context.state, 'suspended');
  assert.equal(context.live().length, 0);
  life.emit('restored');
  await advance(1000);
  assert.equal(context.started.length, 1);
  assert.equal(context.suspendCalls, 1);
  assert.equal(device.state, 'suspended');
  leave();
});

void test('the old button deadline cannot suspend Practice, a resumed fight or the title', async (t) => {
  const { context, menu, life, advance } = await breakRoom(t);
  let paused = true;
  menu.press();
  const leave = menu.duringPause(life, () => paused);
  const practice = menu.duringPractice();
  await advance(600);
  assert.equal(context.suspendCalls, 0);
  menu.press();
  practice();
  paused = false;
  await advance(600);
  assert.equal(context.suspendCalls, 0);
  leave();
  menu.press();
  const close = menu.duringPause(life, () => true);
  const title = menu.open(life);
  await advance(600);
  assert.equal(context.suspendCalls, 0);
  assert.equal(context.state, 'running');
  title();
  close();
});

void test('an interrupted menu device is left to the platform and an abandoned pause never sleeps its successor', async (t) => {
  const { device, context, menu, life, advance } = await breakRoom(t);
  menu.press();
  const leave = menu.duringPause(life, () => true);
  context.interrupt();
  await advance(700);
  assert.equal(device.state, 'interrupted');
  assert.equal(context.suspendCalls, 0);
  leave();
  context.endInterruption();
  await advance(700);
  life.emit('hidden');
  assert.equal(context.state, 'running');
  assert.equal(context.suspendCalls, 0);
});
