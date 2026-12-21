import assert from 'node:assert/strict';
import test, { type TestContext } from 'node:test';
import { bookPractice } from '../../src/rehearsal-book';
import { PRACTICE_PICTURES } from '../../src/view/footwork/drill';
import { practiceFixture } from './fixture';

async function rehearsal(
  t: TestContext,
  deviceClass: 'mobile' | 'desktop' = 'mobile',
) {
  const { host, audio, requests, render, stage, platform } =
    await practiceFixture(t, deviceClass);
  const booking = bookPractice('load');
  assert.equal(bookPractice('load'), booking);
  const { PracticePictures, PracticeRoom } = await booking;
  const book = new PracticePictures(host);
  const close = () => book.dispose();
  const enter = () => new PracticeRoom(host, audio, null, book);
  const bytes = () => audio.files.cpuBytesOf('image');
  t.after(close);
  return { close, enter, bytes, requests, render, stage, platform };
}

void test('returning from title Practice keeps only one completed set until the player leaves Moves', async (t) => {
  const { close, enter, bytes, requests, render, stage, platform } =
    await rehearsal(t);
  assert.equal(bytes(), 0);
  const first = enter();
  assert.equal(await first.open(), true);
  const count = requests.length;
  const ready = bytes();
  first.press('L');
  first.dispose();
  assert.ok(ready > 0);
  assert.equal(bytes(), ready);
  assert.equal(stage.children.length, 0);
  assert.equal(platform.frames.listening, 0);
  const second = enter();
  assert.equal(await second.open(), true);
  assert.equal(stage.children.length, 1);
  assert.equal(requests.length, count);
  assert.equal(render.uploads.openings, PRACTICE_PICTURES.length);
  second.dispose();
  close();
  assert.equal(bytes(), 0);
});

void test('hidden, lost and closed books release the waiting set without holding an interrupted title room', async (t) => {
  const { close, enter, bytes, render, platform } = await rehearsal(t);
  const early = enter();
  const pending = early.open();
  early.dispose();
  assert.equal(await pending, false);
  assert.equal(bytes(), 0);
  const ready = enter();
  assert.equal(await ready.open(), true);
  ready.dispose();
  platform.emit('hidden');
  assert.equal(bytes(), 0);
  platform.emit('visible');
  const retry = enter();
  assert.equal(await retry.open(), true);
  retry.dispose();
  render.lose();
  assert.equal(bytes(), 0);
  render.restore();
  const last = enter();
  assert.equal(await last.open(), true);
  close();
  last.dispose();
  assert.equal(bytes(), 0);
});

void test('desktop Practice returns its waiting bitmaps on page disposal without forcing a GPU upload', async (t) => {
  const { enter, bytes, render } = await rehearsal(t, 'desktop');
  const room = enter();
  await room.open();
  room.dispose();
  assert.ok(bytes() > 0);
  assert.equal(render.uploads.openings, 0);
  render.scope('page').dispose();
  assert.equal(bytes(), 0);
});
