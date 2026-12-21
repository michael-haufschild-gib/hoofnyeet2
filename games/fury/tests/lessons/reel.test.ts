import { bookTour } from '../../src/view/footwork/performance';
import assert from 'node:assert/strict';
import test, { type TestContext } from 'node:test';
import { PracticeRoom, PRACTICE_SOUNDS } from '../../src/practice';
import { FOOTWORK } from '../../src/sim/footwork';
import { STEP } from '../../src/sim/tuning';
import { Litter } from '../../src/view/arena/litter';
import { FuryArt } from '../../src/view/art';
import { PRACTICE_PICTURES } from '../../src/view/footwork/drill';
import { practiceFixture } from '../moves/fixture';

const tall = { x: 24, y: 105, width: 272, height: 153 };
const wide = { x: 38, y: 78, width: 240, height: 135 };

async function onLoan(t: TestContext, motion: 'full' | 'reduced') {
  const page = await practiceFixture(t, 'mobile', motion);
  const { host, audio, stage, requests } = page;
  const art = new FuryArt(audio.files);
  const scene = stage.addChild(new Litter().view);
  const hidden = stage.addChild(new Litter().view);
  hidden.renderable = false;
  await Promise.all([
    bookTour(),
    ...PRACTICE_PICTURES.map((path) => art.load(path)),
  ]);
  await audio.load(PRACTICE_SOUNDS);
  const fetched = requests.length;
  const room = new PracticeRoom(host, audio, art);
  assert.equal(await room.open(), true);
  const find = (label: string) => {
    const item = stage.getChildByLabel(label, true);
    if (!item) throw new Error('Missing ' + label);
    return item;
  };
  return { ...page, art, room, scene, hidden, fetched, find };
}

void test('a still of the first earned POWER holds all three defendants on their summons without starting sound or a clock', async (t) => {
  const {
    art,
    room,
    platform,
    render,
    context,
    find,
    scene,
    hidden,
    fetched,
    requests,
  } = await onLoan(t, 'reduced');
  const first = FOOTWORK[0];
  if (!first) throw new Error('Missing first POWER');
  room.place(tall, first);
  assert.equal(scene.renderable, false);
  assert.equal(find('bag-left').visible, false);
  const paper = find('summons');
  assert.equal(paper.visible, true);
  assert.equal(find('hoof tack').visible, true);
  assert.equal(find('defendant 1').visible, true);
  assert.equal(find('defendant 2').visible, true);
  assert.equal(find('defendant 3').visible, true);
  assert.equal(find('defendant 4').visible, false);
  const origin = paper.getGlobalPosition();
  const tail = find('practice').getChildByLabel('tail', true);
  if (!tail) throw new Error('Missing tail');
  const heldTip = tail.getGlobalPosition();
  assert.ok(origin.x > tall.x && origin.x < tall.x + tall.width / 2);
  assert.ok(origin.y > tall.y && origin.y < tall.y + tall.height);
  const held = render.draws;
  platform.frame(7000);
  assert.equal(render.draws, held);
  assert.equal(platform.frames.listening, 0);
  assert.equal(context.started.length, 0);
  room.place(wide, first);
  assert.equal(find('summons'), paper);
  assert.ok(paper.getGlobalPosition().y < wide.y + wide.height);
  room.place(tall, first);
  assert.deepEqual(paper.getGlobalPosition(), origin);
  assert.deepEqual(tail.getGlobalPosition(), heldTip);
  room.place(tall);
  assert.equal(find('Power moves').visible, false);
  assert.equal(find('bag-left').visible, true);
  room.dispose();
  assert.equal(scene.renderable, true);
  assert.equal(hidden.renderable, false);
  assert.equal(requests.length, fetched);
  assert.equal(render.canvases, 1);
  assert.equal(render.uploads.openings, 0);
  art.dispose();
});

void test('the miniature plays the whole Last Barbecue then holds its strike for replay, respecting mute and the paused stage', async (t) => {
  const {
    art,
    room,
    platform,
    context,
    audio,
    stage,
    find,
    scene,
    fetched,
    requests,
  } = await onLoan(t, 'full');
  const late = FOOTWORK[44];
  if (!late) throw new Error('Missing Last Barbecue');
  const still = () => room.place(wide, late);
  room.perform(late.code, late.side, still);
  room.place(tall);
  const voices = context.started.length;
  assert.ok(voices > 1);
  const impact = STEP * 251 * 1000;
  platform.frame(impact - 10);
  const chef = find('barbecue chef');
  assert.equal(chef.visible, true);
  platform.frame(impact + 10);
  assert.equal(chef.visible, false);
  assert.equal(find('blackened boar').visible, true);
  room.place(wide);
  platform.frame(impact + 1120);
  assert.equal(find('flying spare rib').visible, true);
  const halo = find('halo').getGlobalPosition();
  assert.ok(halo.x > wide.x && halo.x < wide.x + wide.width);
  assert.ok(halo.y > wide.y && halo.y < wide.y + wide.height);
  platform.frame(impact + 1800);
  assert.equal(find('flying spare rib').visible, false);
  assert.equal(
    stage
      .getChildrenByLabel('scorched guest', true)
      .filter((guest) => guest.visible).length,
    8,
  );
  assert.equal(platform.frames.listening, 0);
  assert.equal(context.started.length, voices);
  audio.setMix({ music: true, effects: false });
  room.perform(late.code, late.side, still);
  assert.equal(find('barbecue chef'), chef);
  assert.equal(chef.visible, true);
  assert.equal(context.started.length, voices);
  assert.equal(platform.frames.listening, 1);
  room.dispose();
  assert.equal(platform.frames.listening, 0);
  assert.equal(requests.length, fetched);
  assert.equal(scene.renderable, true);
  art.dispose();
});
