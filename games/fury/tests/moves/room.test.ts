import { bookTour } from '../../src/view/footwork/performance';
import assert from 'node:assert/strict';
import test from 'node:test';
import { Litter } from '../../src/view/arena/litter';
import { FuryArt } from '../../src/view/art';
import { PRACTICE_PICTURES } from '../../src/view/footwork/drill';
import { PracticeRoom, PRACTICE_SOUNDS } from '../../src/practice';
import { practiceFixture } from './fixture';

const box = { x: 20, y: 100, width: 340, height: 250 };

void test('title Practice waits for its own pictures, uses one renderer and frees its image and frame claims on exit', async (t) => {
  const { host, audio, render, platform, requests, stage } =
    await practiceFixture(t);
  const room = new PracticeRoom(host, audio, null);
  assert.deepEqual(requests, []);
  assert.equal(await room.open(), true);
  assert.equal(
    requests.length,
    PRACTICE_PICTURES.length + PRACTICE_SOUNDS.length,
  );
  assert.equal(render.canvases, 1);
  assert.equal(render.uploads.openings, PRACTICE_PICTURES.length);
  room.place(box);
  assert.equal(stage.children.length, 1);
  room.press('L');
  platform.frame(50);
  assert.ok(render.draws > 0);
  assert.ok(audio.files.cpuBytesOf('image') > 0);
  room.dispose();
  room.dispose();
  assert.equal(stage.children.length, 0);
  assert.equal(audio.files.cpuBytesOf('image'), 0);
  const draws = render.draws;
  platform.frame(80);
  assert.equal(render.draws, draws);
});

void test('closing the title during media preparation releases late images and never mounts a practice actor', async (t) => {
  const { host, audio, stage } = await practiceFixture(t);
  const room = new PracticeRoom(host, audio, null);
  const opening = room.open();
  room.dispose();
  assert.equal(await opening, false);
  assert.equal(stage.children.length, 0);
  assert.equal(audio.files.cpuBytesOf('image'), 0);
});

void test('a paused rehearsal borrows the cached set and restores the hidden arena exactly on disposal', async (t) => {
  const { host, audio, render, platform, requests, stage } =
    await practiceFixture(t);
  const art = new FuryArt(audio.files);
  t.after(() => art.dispose());
  await Promise.all([
    bookTour(),
    ...PRACTICE_PICTURES.map((path) => art.load(path)),
  ]);
  await audio.load(PRACTICE_SOUNDS);
  const planned = requests.length;
  const active = stage.addChild(new Litter().view);
  const hidden = stage.addChild(new Litter().view);
  hidden.renderable = false;
  const room = new PracticeRoom(host, audio, art);
  assert.equal(await room.open(), true);
  room.place(box);
  assert.equal(active.renderable, false);
  const start = render.draws;
  const pump = platform.frames.onFrame(() => render.render());
  room.press('R');
  platform.frame(64);
  assert.equal(render.draws, start + 1);
  platform.frame(80);
  assert.equal(render.draws, start + 2);
  pump();
  room.place({ x: 10, y: 40, width: 720, height: 180 });
  assert.equal(requests.length, planned);
  assert.equal(render.uploads.openings, 0);
  render.scope('level').dispose();
  assert.equal(active.renderable, true);
  assert.equal(hidden.renderable, false);
  assert.equal(stage.children.length, 2);
  assert.equal(
    PRACTICE_PICTURES.every((path) => art.ready(path)),
    true,
  );
  art.dispose();
});

void test('a paused room with a missing required picture refuses to draw or fetch until the owner recovers', async (t) => {
  const { host, audio, requests, stage } = await practiceFixture(t);
  const art = new FuryArt(audio.files);
  t.after(() => art.dispose());
  const room = new PracticeRoom(host, audio, art);
  await assert.rejects(room.open(), /unavailable/);
  room.dispose();
  assert.equal(stage.children.length, 0);
  assert.deepEqual(requests, []);
});

void test('the earned act and Replay keep Buttercup on her live marks, leaving both sheep and every control outside the show', async (t) => {
  const { host, audio, platform, requests, stage } = await practiceFixture(t);
  const room = new PracticeRoom(host, audio, null);
  await room.open();
  const fetched = requests.length;
  const rig = stage.getChildByLabel('practice', true);
  const pony = rig?.getChildByLabel('pony');
  const bag = rig?.getChildByLabel('bag-left');
  if (!rig || !pony || !bag) throw new Error('Practice rig missing');
  let finishes = 0;
  const done = () => {
    finishes++;
  };
  room.place(box);
  assert.equal(bag.visible, true);
  room.perform('LLXRR.RX', 1, done);
  assert.equal(rig.visible, true);
  assert.equal(rig.x, 190);
  assert.equal(rig.y, 290);
  assert.equal(rig.scale.x, 340 / 760);
  assert.equal(pony.scale.x, -1);
  assert.equal(bag.visible, false);
  room.place({ x: 5, y: 0, width: 310, height: 500 });
  assert.equal(rig.x, 160);
  assert.equal(rig.y, 415);
  assert.equal(rig.scale.x, 310 / 580);
  platform.frame(5000);
  assert.equal(finishes, 1);
  assert.equal(platform.frames.listening, 0);
  room.place(box);
  assert.equal(bag.visible, true);
  room.perform('LLXRR.RX', 1, done);
  platform.emit('hidden');
  platform.emit('blur');
  assert.equal(finishes, 2);
  assert.equal(platform.frames.listening, 0);
  assert.equal(requests.length, fetched);
  room.perform('LLRR.LL', -1, done);
  assert.equal(pony.scale.x, 1);
  room.dispose();
  assert.equal(finishes, 2);
  assert.equal(platform.frames.listening, 0);
  assert.equal(pony.destroyed, true);
});

void test('context loss cancels one active act and the restored canvas takes a new pose without a second download', async (t) => {
  const { host, audio, platform, requests, render } = await practiceFixture(t);
  const room = new PracticeRoom(host, audio, null);
  await room.open();
  const fetched = requests.length;
  let finishes = 0;
  room.place(box);
  room.perform('LLRR.LL', -1, () => {
    finishes++;
  });
  render.lose();
  assert.equal(finishes, 1);
  assert.equal(platform.frames.listening, 0);
  const drawn = render.draws;
  render.restore();
  room.place(box);
  assert.equal(render.draws, drawn + 1);
  assert.equal(requests.length, fetched);
  room.dispose();
});

void test('POWER and SPECIAL pads never fake a physical kick or launch an act while the matcher waits for its other thumb', async (t) => {
  const { host, audio, platform, stage } = await practiceFixture(t);
  const room = new PracticeRoom(host, audio, null);
  await room.open();
  room.place(box);
  room.press('P');
  room.press('S');
  assert.equal(platform.frames.listening, 0);
  const bag = stage.getChildByLabel('bag-right', true);
  assert.equal(bag?.rotation, 0);
  room.dispose();
});

void test('the desktop title retains its ordinary bitmap policy and never pre-uploads a joke to a waiting GPU', async (t) => {
  const { host, audio, render, stage } = await practiceFixture(t, 'desktop');
  const room = new PracticeRoom(host, audio, null);
  assert.equal(await room.open(), true);
  assert.equal(render.uploads.openings, 0);
  assert.equal(stage.children.length, 1);
  room.dispose();
  assert.equal(audio.files.cpuBytesOf('image'), 0);
});

function ownerOf(node: unknown) {
  if (!node || typeof node !== 'object' || !('context' in node))
    throw new Error('Missing practice drawing');
  const context = node.context;
  if (!context || typeof context !== 'object' || !('destroyed' in context))
    throw new Error('Missing drawing context');
  return context;
}

void test('repeated paused rehearsals destroy their curtain, ropes and shadow drawing contexts without taking the shared picture', async (t) => {
  const { host, audio, stage } = await practiceFixture(t);
  const art = new FuryArt(audio.files);
  await Promise.all(PRACTICE_PICTURES.map((path) => art.load(path)));
  await audio.load(PRACTICE_SOUNDS);
  const sheep = art.actor('sheep');
  const contexts = new Set<ReturnType<typeof ownerOf>>();
  for (let i = 0; i < 4; i++) {
    const room = new PracticeRoom(host, audio, art);
    await room.open();
    room.place(box);
    const set = stage.getChildByLabel('rehearsal');
    if (!set) throw new Error('Missing practice');
    contexts.add(ownerOf(set.children[0]));
    contexts.add(ownerOf(set.getChildByLabel('left velvet', true)));
    contexts.add(ownerOf(set.getChildByLabel('boards', true)));
    contexts.add(ownerOf(set.getChildByLabel('pony:shadow', true)));
    contexts.add(ownerOf(set.getChildByLabel('bag-left', true)?.children[0]));
    contexts.add(ownerOf(set.getChildByLabel('bag-right', true)?.children[0]));
    room.dispose();
    assert.equal(stage.children.length, 0);
    assert.equal(art.actor('sheep'), sheep);
    assert.equal(sheep.destroyed, false);
  }
  art.dispose();
  assert.equal(Array.from(contexts).filter((c) => !c.destroyed).length, 0);
});

void test('the earned show takes the opposite lead without inventing a second kick, then Skip restores the original bag and turn', async (t) => {
  const { host, audio, platform, stage } = await practiceFixture(t);
  const room = new PracticeRoom(host, audio, null);
  try {
    await room.open();
    const pony = stage.getChildByLabel('pony', true);
    const left = stage.getChildByLabel('bag-left', true);
    const right = stage.getChildByLabel('bag-right', true);
    const performance = stage.getChildByLabel('Power moves', true);
    if (!pony || !left || !right || !performance)
      throw new Error('Practice rig missing');
    room.place(box);
    room.press('L');
    room.perform('LLRR.RR', 1, () => assert.fail('Skip ended the score twice'));
    platform.frame(80);
    assert.equal(pony.scale.x, -1);
    assert.equal(performance.visible, true);
    const stageParent = performance.parent;
    const rig = stage.getChildByLabel('practice', true);
    if (!stageParent || !rig) throw new Error('No fighting floor');
    assert.equal(rig.parent, stageParent);
    assert.ok(
      stageParent.getChildIndex(performance) < stageParent.getChildIndex(rig),
    );
    room.stop();
    room.place(box);
    assert.equal(performance.visible, false);
    assert.equal(pony.scale.x, 1);
    assert.notEqual(left.rotation, 0);
    assert.equal(right.rotation, 0);
    assert.equal(platform.frames.listening, 0);
  } finally {
    room.dispose();
  }
});

void test('rehearsal keeps one quiet idle frame owner, sleeps while hidden and returns to the same marked boards', async (t) => {
  const { host, audio, platform, render, stage, requests } =
    await practiceFixture(t);
  const room = new PracticeRoom(host, audio, null);
  await room.open();
  const count = requests.length;
  room.place(box);
  const leave = room.rehearse();
  const lamp = stage.getChildByLabel('left followspot', true);
  const wing = stage.getChildByLabel('left velvet', true);
  const boards = stage.getChildByLabel('boards', true);
  const rig = stage.getChildByLabel('practice', true);
  if (!lamp || !wing || !boards || !rig) throw new Error('Stage missing');
  const hinge = lamp.rotation;
  const home = wing.x;
  const opening = render.draws;
  assert.equal(boards.getGlobalPosition().y, rig.getGlobalPosition().y);
  assert.equal(platform.frames.listening, 1);
  platform.frame(16);
  platform.frame(33);
  assert.equal(render.draws, opening);
  platform.frame(50);
  assert.equal(render.draws, opening + 1);
  assert.notEqual(lamp.rotation, hinge);
  platform.emit('blur');
  platform.emit('hidden');
  assert.equal(platform.frames.listening, 0);
  platform.frame(256);
  assert.equal(render.draws, opening + 1);
  platform.emit('visible');
  platform.emit('focus');
  room.press('L');
  platform.frame(270);
  assert.equal(render.draws, opening + 2);
  assert.equal(platform.frames.listening, 1);
  leave?.();
  assert.equal(platform.frames.listening, 0);
  room.perform('LLRR.LLR', -1, () => undefined);
  platform.frame(670);
  assert.ok(wing.x < home);
  assert.equal(boards.getGlobalPosition().y, rig.getGlobalPosition().y);
  room.place({ x: 0, y: 10, width: 310, height: 530 });
  assert.equal(boards.getGlobalPosition().y, rig.getGlobalPosition().y);
  room.stop();
  room.place(box);
  assert.equal(wing.x, home);
  assert.equal(requests.length, count);
  room.dispose();
  assert.equal(platform.frames.listening, 0);
});

void test('a reduced motion rehearsal rests until an actual hoof starts the action', async (t) => {
  const { host, audio, platform, render } = await practiceFixture(
    t,
    'mobile',
    'reduced',
  );
  const room = new PracticeRoom(host, audio, null);
  await room.open();
  room.place(box);
  const leave = room.rehearse();
  const count = render.draws;
  platform.frame(300);
  assert.equal(render.draws, count);
  assert.equal(platform.frames.listening, 0);
  room.press('R');
  platform.frame(317);
  assert.equal(render.draws, count + 1);
  leave?.();
  room.dispose();
  assert.equal(platform.frames.listening, 0);
});

void test('the sparring ropes meet the rigging on tall, wide and shallow stages and retract for the performance', async (t) => {
  const { host, audio, stage } = await practiceFixture(t);
  const room = new PracticeRoom(host, audio, null);
  await room.open();
  for (const [width, height] of [
    [320, 440],
    [844, 86],
    [540, 220],
  ] as const) {
    room.place({ x: 4, y: 19, width, height });
    const rope = stage.getChildByLabel('bag-left', true);
    const flies = stage.getChildByLabel('bag hangers', true);
    if (!rope || !flies) throw new Error('Missing rigging');
    assert.equal(flies.getBounds().top, 19);
    assert.ok(flies.getBounds().bottom >= rope.getGlobalPosition().y);
    assert.ok(flies.getBounds().left < rope.getGlobalPosition().x);
    assert.ok(flies.getBounds().left >= 4);
  }
  room.perform('LLRR.LL', -1, () => undefined);
  assert.equal(stage.getChildByLabel('bag hangers', true)?.visible, false);
  room.dispose();
});
