import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import { join } from 'node:path';
import { setImmediate } from 'node:timers/promises';
import test from 'node:test';
import { openStore, ProfileMirror } from '@kiln/platform';
import { exitLifecycle } from '../src/bootstrap.ts';
import { diskAccess } from './access.mjs';
import { profileWindow } from './profile-window.mjs';

async function busy(t) {
  const page = await profileWindow(t);
  const boxes = [];
  t.mock.timers.enable({ apis: ['setTimeout'] });
  page.dialog.showMessageBox = (parent, options) => {
    assert.equal(parent, page.win);
    const { promise, resolve } = Promise.withResolvers();
    boxes.push({ ...options, answer: (response) => resolve({ response }) });
    return promise;
  };
  return { ...page, boxes, tick: (ms) => t.mock.timers.tick(ms) };
}

void test('a 22 second renderer stall during close gets one save request and no warning', async (t) => {
  const { request, tick, boxes, sent, finish, events, commit } = await busy(t);
  request();
  tick(22000);
  request();
  assert.equal(boxes.length, 0);
  assert.deepEqual(sent, [['profile:finish', 1]]);
  assert.equal((await commit(1, true)).status, 'ok');
  await finish(1, true);
  tick(30000);
  assert.deepEqual(events, ['held', 'held', 'closed']);
  assert.equal(boxes.length, 0);
});

void test('a slow disk acknowledgement still saves the final checkpoint flushed by pagehide before quitting', async (t) => {
  const { handlers, frame, request, finish, tick, boxes, events, root } =
    await busy(t);
  const gate = Promise.withResolvers();
  const writer = {
    async commit(job) {
      await gate.promise;
      return handlers.get('profile:commit')(frame, job);
    },
  };
  const mirror = new ProfileMirror(
    writer,
    await handlers.get('profile:load')(frame),
    diskAccess(false),
  );
  let drain;
  const life = exitLifecycle(
    {
      beforeExit: (fn) => {
        drain = fn;
      },
    },
    mirror,
  );
  const store = openStore(
    {
      key: 'hoof-and-yeet:fury',
      version: 1,
      fresh: () => ({ bestWorlds: 0 }),
      parse: (value) => value,
      migrate: {},
    },
    mirror,
    life,
  );
  store.write({ bestWorlds: 185 });
  store.write({ bestWorlds: 186 });
  request();
  const closing = drain();
  assert.equal(life.visibility, 'hidden');
  assert.deepEqual(JSON.parse(mirror.get('hoof-and-yeet:fury')).data, {
    bestWorlds: 186,
  });
  tick(60000);
  assert.equal(mirror.status(), 'writing');
  assert.equal(boxes.length, 1);
  assert.deepEqual(events, ['held']);
  gate.resolve();
  const saved = await closing;
  assert.equal(saved, true);
  await finish(1, saved);
  assert.equal(boxes[0].signal.aborted, true);
  boxes[0].answer(0);
  await setImmediate();
  assert.deepEqual(events, ['held', 'closed']);
  assert.deepEqual((await readdir(root)).sort(), [
    'progress.kv',
    'progress.kv.previous',
  ]);
  for (const [file, level] of [
    ['progress.kv', 186],
    ['progress.kv.previous', 185],
  ]) {
    const record = JSON.parse(await readFile(join(root, file), 'utf8'));
    assert.deepEqual(JSON.parse(record.text).data, { bestWorlds: level });
  }
  store.close();
});

void test('a closed window cancels a pending wait sheet without sending a spurious resume', async (t) => {
  const { request, tick, sent, boxes, win } = await busy(t);
  request();
  tick(30000);
  win.emit('closed');
  assert.equal(boxes[0].signal.aborted, true);
  boxes[0].answer(0);
  await setImmediate();
  assert.deepEqual(sent, [['profile:finish', 1]]);
});

void test('a late save receipt dismisses the wait prompt and seals the file after its accepted writes', async (t) => {
  const { request, tick, boxes, sent, finish, events, commit, root } =
    await busy(t);
  request();
  tick(29999);
  assert.equal(boxes.length, 0);
  tick(1);
  request();
  assert.equal(boxes.length, 1);
  const [box] = boxes;
  assert.match(box.message, /waiting/i);
  assert.deepEqual([box.defaultId, box.cancelId], [0, 0]);
  assert.deepEqual(box.buttons, ['Return to game', 'Quit without saving']);
  await finish(2, true);
  assert.equal(box.signal.aborted, false);
  const pending = commit(1, true).then((ack) => events.push(ack.status));
  const leaving = finish(1, true);
  assert.equal(box.signal.aborted, true);
  box.answer(0);
  await Promise.all([pending, leaving]);
  assert.deepEqual(sent, [['profile:finish', 1]]);
  assert.deepEqual(events, ['held', 'held', 'ok', 'closed']);
  assert.deepEqual(await readdir(root), ['boot.kv']);
  const boot = JSON.parse(await readFile(join(root, 'boot.kv'), 'utf8'));
  assert.equal(JSON.parse(boot.text).data.clean, true);
  assert.equal((await commit(2, false)).status, 'blocked');
});

void test('a real failure after timeout replaces the wait prompt and only the current decision may quit', async (t) => {
  const { request, tick, boxes, sent, finish, events, commit } = await busy(t);
  request();
  tick(30000);
  const failed = finish(1, false);
  assert.equal(boxes[0].signal.aborted, true);
  boxes[0].answer(1);
  await setImmediate();
  assert.equal(boxes.length, 2);
  assert.match(boxes[1].message, /could not be saved/i);
  await finish(1, true);
  assert.deepEqual(events, ['held']);
  boxes[1].answer(0);
  await failed;
  assert.deepEqual(sent, [
    ['profile:finish', 1],
    ['profile:visibility', 'visible'],
  ]);
  assert.equal((await commit(1, false)).status, 'ok');
  request();
  await finish(2, true);
  assert.deepEqual(events, ['held', 'held', 'closed']);
});

void test('returning from a timed out quit keeps the profile open and invalidates the delayed reply across a second close', async (t) => {
  const { request, tick, boxes, sent, finish, events, commit, win } =
    await busy(t);
  request();
  tick(30000);
  win.emit('minimize');
  boxes[0].answer(0);
  await setImmediate();
  await finish(1, true);
  assert.equal((await commit(1, false)).status, 'ok');
  request();
  tick(30000);
  await finish(1, true);
  assert.equal(boxes[1].signal.aborted, false);
  assert.deepEqual(sent, [
    ['profile:finish', 1],
    ['profile:visibility', 'hidden'],
    ['profile:finish', 2],
  ]);
  assert.deepEqual(events, ['held', 'held']);
  boxes[1].answer(1);
  await setImmediate();
  await finish(2, false);
  assert.equal((await commit(2, true)).status, 'blocked');
  assert.deepEqual(events, ['held', 'held', 'closed']);
  assert.equal(boxes.length, 2);
});
