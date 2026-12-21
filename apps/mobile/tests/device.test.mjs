import assert from 'node:assert/strict';
import { test } from 'node:test';
import { impulses } from '../src/device.ts';
import { MobileLife, MobileBack } from '../src/lifecycle.ts';

void test('a native foreground event before a stale first snapshot wins and duplicate activities fire once', async () => {
  const life = new MobileLife();
  const seen = [];
  const stop = life.on((event) => seen.push(event));
  const pending = Promise.withResolvers();
  const opened = life.initial(() => pending.promise);
  life.state({ isActive: true });
  pending.resolve({ isActive: false });
  await opened;
  life.state({ isActive: true });
  assert.equal(life.visibility, 'visible');
  life.interrupt();
  assert.deepEqual(seen, ['visible', 'hidden', 'visible']);
  life.state({ isActive: false });
  life.interrupt();
  stop();
  life.state({ isActive: true });
  assert.deepEqual(seen, ['visible', 'hidden', 'visible', 'hidden']);
});

void test('back on a covered screen reaches the active panel without draining or minimizing', async () => {
  const actions = [];
  const back = new MobileBack(
    {
      async drain() {
        actions.push('drain');
        return true;
      },
    },
    async () => {
      actions.push('minimize');
    },
  );
  await back.request();
  const done = back.subscribe(() => {
    actions.push('close');
    return 'handled';
  });
  await back.request();
  done();
  await back.request();
  assert.deepEqual(actions, ['close']);
});

void test('a title gesture, replaced owner or failed write cancels an in-flight Android minimize', async () => {
  const exits = [];
  let gate;
  const back = new MobileBack({ drain: () => gate.promise }, async () => {
    exits.push('exit');
  });
  const first = back.subscribe(() => 'title');
  async function request(action, ok = true) {
    gate = Promise.withResolvers();
    const waiting = back.request();
    action();
    gate.resolve(ok);
    await waiting;
  }
  const still = () => true;
  await request(back.cancel);
  await request(() => back.subscribe(() => 'title'));
  first();
  await request(still, false);
  assert.deepEqual(exits, []);
  await request(still);
  assert.deepEqual(exits, ['exit']);
});

void test('two back events waiting on the same progress write minimize only once', async () => {
  const pending = Promise.withResolvers();
  let exits = 0;
  const back = new MobileBack({ drain: () => pending.promise }, async () => {
    exits++;
  });
  back.subscribe(() => 'title');
  const both = Promise.all([back.request(), back.request()]);
  pending.resolve(true);
  await both;
  assert.equal(exits, 1);
});

void test('rapid impact requests coalesce while one heavy impact preempts a lighter one without delayed vibrations', () => {
  let now = 0;
  let ready = false;
  const fired = [];
  const pad = impulses(
    { now: () => now },
    async (size) => {
      fired.push([now, size]);
    },
    () => ready,
  );
  pad.pulse(20);
  ready = true;
  pad.pulse([0, 20, 23]);
  pad.pulse(8);
  now = 55;
  pad.pulse(14);
  now = 90;
  pad.pulse([30, 80, 90]);
  now = 150;
  pad.pulse(40);
  now = 209;
  pad.pulse(100);
  now = 210;
  pad.pulse(32);
  now = 409;
  pad.pulse(17);
  now = 410;
  pad.pulse([14, 70, 30]);
  assert.deepEqual(fired, [
    [0, 'light'],
    [90, 'heavy'],
    [210, 'heavy'],
    [410, 'medium'],
  ]);
});

void test('a vibration motor failing after startup attempts one impulse and never retries every frame', async () => {
  let calls = 0;
  let now = 0;
  const pad = impulses(
    { now: () => now },
    async () => {
      calls++;
      throw new Error('motor');
    },
    () => true,
  );
  pad.pulse(32);
  await Promise.resolve();
  now = 500;
  pad.pulse(14);
  assert.equal(calls, 1);
});
