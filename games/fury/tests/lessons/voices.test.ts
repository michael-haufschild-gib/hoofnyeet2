import assert from 'node:assert/strict';
import test, { type TestContext } from 'node:test';
import { PracticeRoom } from '../../src/practice';
import { practiceFixture } from '../moves/fixture';

async function floor(t: TestContext) {
  const page = await practiceFixture(t, 'mobile', 'reduced');
  const room = new PracticeRoom(page.host, page.audio, null);
  assert.equal(await room.open(), true);
  room.place({ x: 24, y: 105, width: 272, height: 153 });
  const { context } = page;
  const release = context.currentTime + 256 / context.sampleRate + 0.005;
  return { ...page, room, release };
}

void test('leaving Practice fades both kicks and one paired swing while the menu keeps its button', async (t) => {
  const { audio, context, room, release } = await floor(t);
  await audio.load(['hay-bubble']);
  room.press('L');
  room.press('R');
  room.press('S');
  room.press('P');
  audio.menu.press();
  const stops = () => context.started.map((voice) => voice.stopAt);
  assert.deepEqual(stops(), [null, null, null, null]);
  room.dispose();
  room.dispose();
  assert.deepEqual(stops(), [release, release, release, null]);
});

void test('a muted rehearsal cannot reveal a stale pad on unmute and a fresh kick still answers', async (t) => {
  const { audio, context, room, release, platform } = await floor(t);
  room.press('L');
  audio.setMix({ music: true, effects: false });
  room.press('R');
  audio.setMix({ music: true, effects: true });
  room.press('L');
  const stops = () => context.started.map((voice) => voice.stopAt);
  assert.deepEqual(stops(), [release, null]);
  platform.emit('blur');
  assert.deepEqual(stops(), [release, release]);
  room.dispose();
});

void test('a replay keeps its own attacks when Stop releases a running preview and its future stamps', async (t) => {
  const { context, room, release } = await floor(t);
  const perform = () =>
    room.perform('LLRR.LL', -1, () => assert.fail('Skip completed twice'));
  perform();
  room.stop();
  perform();
  const first = context.started.slice(0, 4);
  const second = context.started.slice(4);
  assert.deepEqual(
    first.map((v) => v.stopAt),
    [release, 0, 0, 0],
  );
  assert.deepEqual(
    second.map((v) => v.stopAt),
    [null, null, null, null],
  );
  room.dispose();
  assert.deepEqual(
    second.map((v) => v.stopAt),
    [release, 0, 0, 0],
  );
});

void test('reduced motion can park the last kick without cutting off a newer swing', async (t) => {
  const { platform, room, context, release } = await floor(t);
  platform.frame(100);
  room.press('L');
  platform.frame(1249);
  room.press('S');
  platform.frame(1251);
  assert.equal(platform.frames.listening, 0);
  assert.equal(context.started[1]?.stopAt, null);
  room.dispose();
  assert.equal(context.started[1]?.stopAt, release);
});
