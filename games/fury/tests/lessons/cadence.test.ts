import assert from 'node:assert/strict';
import test, { type TestContext } from 'node:test';
import { signal } from '../../../../packages/core/src/index';
import { PracticeRoom } from '../../src/practice';
import { practiceFixture } from '../moves/fixture';

const box = { x: 10, y: 80, width: 300, height: 200 };

type Page = Awaited<ReturnType<typeof practiceFixture>>;

function meter(page: Page, room: PracticeRoom) {
  const { platform, render } = page;
  const powerSaving = signal(false);
  Object.assign(platform, { powerSaving });
  const count = (hz: number, callbacks: number) => {
    const { draws } = render;
    const start = platform.frames.ms;
    for (let i = 1; i <= callbacks; i++)
      platform.frame(start + (i * 1000) / hz);
    return render.draws - draws;
  };
  return { ...page, room, count, powerSaving };
}

async function onStage(
  t: TestContext,
  device: 'mobile' | 'desktop',
  check: (page: ReturnType<typeof meter>) => void,
) {
  const page = await practiceFixture(t, device);
  const room = new PracticeRoom(page.host, page.audio, null);
  try {
    const session = meter(page, room);
    assert.equal(await room.open(1), true);
    room.place(box);
    check(session);
  } finally {
    // The fixture's first after hook checks all decoded bitmaps.
    room.dispose();
  }
}

void test('Practice keeps one idle listener and every fresh hoof takes its next callback on a saving phone', async (t) => {
  await onStage(t, 'mobile', (page) => {
    const { room, count, powerSaving, platform, context, stage: set } = page;
    powerSaving.set(true);
    room.rehearse();
    assert.equal(count(120, 120), 20);
    room.press('L');
    assert.equal(count(144, 13), 13);
    assert.equal(count(144, 24), 8);
    const left = set.getChildByLabel('bag-left', true);
    const right = set.getChildByLabel('bag-right', true);
    if (!left || !right) assert.fail('Missing rehearsal targets');
    const age = (platform.frames.ms - 1000) / 1000;
    const angle = 0.78 * Math.sin(13 * age) * Math.exp(-4.2 * age);
    assert.ok(Math.abs(left.rotation - angle) < 1e-6);
    assert.equal(right.rotation, 0);
    const voices = context.started.length;
    room.press('L');
    room.press('R');
    assert.equal(context.started.length, voices + 2);
    assert.equal(count(144, 1), 1);
    assert.notEqual(left.rotation, 0);
    assert.notEqual(right.rotation, 0);
    assert.equal(count(144, 2), 0);
    powerSaving.set(false);
    assert.equal(count(144, 1), 1);
    assert.equal(count(144, 20), 10);
    assert.equal(platform.frames.listening, 1);
    platform.emit('hidden');
    assert.equal(count(144, 12), 0);
    assert.equal(platform.frames.listening, 0);
  });
});

void test('the summons paints immediately and on both contact callbacks while normal poses follow half rate', async (t) => {
  await onStage(t, 'mobile', (page) => {
    const { room, count, render, platform, context } = page;
    let finishes = 0;
    const before = render.draws;
    room.perform('LLRR.LL', -1, () => {
      finishes++;
    });
    const voices = context.started.length;
    assert.equal(voices, 4);
    assert.equal(render.draws, before + 1);
    assert.equal(count(120, 13), 13);
    assert.equal(count(120, 32), 16);
    assert.equal(count(120, 1), 1);
    assert.equal(count(120, 1), 0);
    assert.equal(count(120, 119), 60);
    assert.equal(count(120, 1), 1);
    assert.equal(count(120, 103), 51);
    assert.equal(finishes, 0);
    platform.frame(2260);
    assert.equal(finishes, 1);
    assert.equal(platform.frames.listening, 0);
    assert.equal(context.started.length, voices);
  });
});

void test('a 165 Hz performance releases on the first callback beyond its curtain even between paint slots', async (t) => {
  await onStage(t, 'mobile', (page) => {
    const { room, count, platform } = page;
    const done: number[] = [];
    room.perform('LLRR.LL', 1, () => done.push(platform.frames.ms));
    // At 165 Hz the second blow lands on callback 230. The curtain falls
    // at tick 271 on callback 373, one slot before the next normal paint.
    count(165, 230);
    assert.equal(count(165, 142), 71);
    assert.deepEqual(done, []);
    const end = (373 * 1000) / 165;
    platform.frame(end);
    assert.deepEqual(done, [end]);
    assert.equal(platform.frames.listening, 0);
  });
});

void test('mobile Practice refits immediately between quarter-rate draws and held frames still paint every pose', async (t) => {
  await onStage(t, 'mobile', (page) => {
    const { room, count, platform, render } = page;
    room.press('R');
    assert.equal(count(240, 13), 13);
    assert.equal(count(240, 40), 10);
    assert.equal(count(240, 1), 0);
    const before = render.draws;
    room.place({ ...box, width: 520, height: 130 });
    assert.equal(render.draws, before + 1);
    platform.frames.holding = true;
    assert.equal(count(240, 8), 8);
    platform.frames.holding = false;
    assert.equal(count(240, 13), 13);
    assert.equal(count(240, 40), 10);
    room.stop();
    assert.equal(count(240, 8), 0);
  });
});

void test('desktop rehearsal keeps every fast kick and performance frame with Battery Saver reported', async (t) => {
  await onStage(t, 'desktop', (page) => {
    const { room, count, powerSaving } = page;
    powerSaving.set(true);
    room.press('L');
    assert.equal(count(165, 44), 44);
    room.perform('LLRR.LL', 1, () => assert.fail('Early completion'));
    assert.equal(count(240, 44), 44);
  });
});
