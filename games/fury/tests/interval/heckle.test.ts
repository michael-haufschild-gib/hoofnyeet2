import assert from 'node:assert/strict';
import test, { before, type TestContext } from 'node:test';
import { bookRoadshow } from '../../src/view/players/booking';
import { placeEnemy } from '../../src/sim/combat/paths';
import { Litter } from '../../src/view/arena/litter';
import { FAN_SHEET } from '../../src/view/arena/supporters';
import { FuryArt } from '../../src/view/art';
import { CastView } from '../../src/view/cast';
import { stagePin } from '../../src/view/openers/first/cameo';
import { wardrobe } from '../../src/view/players/pages';
import { costumePath } from '../../src/view/players/program';
import { chargedWave, marchingSheep } from '../combat/entrants';
import { letteringCanvas } from '../support/lettering';
import { theatre } from '../support/theatre';

before(() => bookRoadshow());

function debate(t: TestContext) {
  letteringCanvas(t);
  const lane = new Litter().view;
  const floor = new Litter().view;
  const art = new FuryArt();
  const cast = new CastView(lane, floor, art);
  t.after(() => {
    cast.clear();
    lane.destroy({ children: true });
    floor.destroy({ children: true });
    art.dispose();
  });
  const s = chargedWave();
  const draw = (time: number) => {
    for (const e of s.enemies) placeEnemy(e, time);
    const dt = time - s.time;
    s.time = time;
    cast.update(s, time, dt, 290);
  };
  return { s, cast, lane, draw };
}

void test('visitor cutouts reuse the shared front row and the moderator’s own felt on every booking', async (t) => {
  const art = theatre(t, 1024, 512);
  const fans = await art.load(FAN_SHEET);
  const page = await art.load(costumePath('hottakes'));
  const parts = wardrobe(art, 'moderator');
  assert.equal(parts[4]?.source, fans.source);
  assert.equal(parts[5]?.source, page.source);
  assert.deepEqual(
    parts
      .slice(4)
      .map(({ frame }) => [frame.x, frame.y, frame.width, frame.height]),
    [
      [101, 4, 31, 58],
      [184, 0, 72, 28],
    ],
  );
  assert.equal(wardrobe(art, 'moderator')[5], parts[5]);
  assert.equal(wardrobe(art, 'downsizer')[4], art.fan('clerkFan'));
  assert.equal(wardrobe(art, 'podfather').length, 4);
});

void test('the podcaster at the front of the pack stays ahead of all three singers and takes his helmet with him', (t) => {
  const { s, lane, cast, draw } = debate(t);
  s.uid = 14;
  const front = marchingSheep(s, 1, 1);
  front.actor = 'podfather';
  front.hard = true;
  const group = ['vibrato', 'noodles', 'lungs'] as const;
  for (const [index, actor] of group.entries()) {
    const e = marchingSheep(s, 1.09 + 0.09 * index, 1);
    e.actor = actor;
  }
  for (const e of s.enemies) e.v = 414;
  for (const step of [0.51, 0.625, 0.85, 0.98]) {
    draw(step);
    const alpha = stagePin(lane, 'podfather');
    for (const name of group)
      assert.ok(alpha.zIndex > stagePin(lane, name).zIndex);
    assert.ok(lane.children.some((c) => c.zIndex === alpha.zIndex + 0.5));
    assert.equal(cast.soapbox.retort(front.uid), 'MUM, PICK ME UP.');
  }
});

void test('reduced motion keeps the mic in hand through the panel argument on both lanes', (t) => {
  const { s, lane, cast, draw } = debate(t);
  cast.motion = 'reduced';
  for (const side of [-1, 1] as const) {
    const speaker = marchingSheep(s, 1, side);
    speaker.actor = 'podfather';
    speaker.v = 414;
  }
  for (let step = 12; step <= 30; step++) {
    draw(step / 30);
    const panels = lane.children.filter((child) => child.label === 'podfather');
    assert.equal(panels.length, 2);
    for (const panel of panels) {
      const hand = stagePin(panel, 'arms');
      const mic = stagePin(panel, 'mic');
      assert.ok(Math.abs(mic.y - hand.y) < 15);
      assert.equal(stagePin(panel, 'host').visible, true);
      assert.equal(stagePin(panel, 'guest').visible, true);
    }
  }
});

void test('reduced motion still swaps the clerk and scanner without flipping the clerk or throwing loose paper', (t) => {
  const { s, lane, cast, draw } = debate(t);
  cast.motion = 'reduced';
  const worker = marchingSheep(s, 1, 1);
  worker.actor = 'downsizer';
  worker.v = 414;
  draw(0.37);
  const clerk = stagePin(lane, 'operator');
  const scanner = stagePin(lane, 'scanner');
  const seat = { x: clerk.x, y: clerk.y };
  assert.ok(clerk.y < scanner.y - 26);
  for (let i = 12; i <= 30; i++) {
    draw(i / 30);
    const top = clerk.toGlobal({ x: 0, y: -25 });
    assert.ok(top.y < clerk.toGlobal({ x: 0, y: 0 }).y - 18);
    assert.equal(stagePin(lane, 'notice').visible, false);
  }
  assert.ok(clerk.x > seat.x + 35);
  assert.ok(scanner.y < seat.y + 19);
});

void test('a faster late arrival gets the lane and the speech bubble before a slower speaker already on stage', (t) => {
  const { s, lane, cast, draw } = debate(t);
  const late = marchingSheep(s, 1.25, -1);
  late.actor = 'duty';
  const early = marchingSheep(s, 1, -1);
  early.actor = 'hoax';
  draw(0.53);
  assert.equal(cast.soapbox.retort(late.uid), undefined);
  assert.equal(cast.soapbox.retort(early.uid), 'GLUG.');
  assert.ok(stagePin(lane, 'hoax').zIndex > stagePin(lane, 'duty').zIndex);
});

void test('two simultaneous hecklers share one balloon and only the speaker gets a reply on the 320 px lane', (t) => {
  const { s, lane, cast, draw } = debate(t);
  const left = marchingSheep(s, 1, -1);
  left.actor = 'moderator';
  const right = marchingSheep(s, 1, 1);
  right.actor = 'podfather';
  draw(0.28);
  draw(0.41);
  const mouth = stagePin(lane, 'heckle');
  assert.equal(mouth.visible, true);
  assert.ok(mouth.x > -200 && mouth.x < -80);
  assert.equal(cast.soapbox.retort(left.uid), 'THREAD LOCKED.');
  assert.equal(cast.soapbox.retort(right.uid), undefined);
  s.enemies.splice(0, 1);
  draw(0.43);
  assert.equal(mouth.visible, false);
  assert.equal(cast.soapbox.retort(left.uid), undefined);
  s.enemies.splice(0);
  const next = marchingSheep(s, 5, 1);
  next.actor = 'moderator';
  draw(4.36);
  assert.equal(stagePin(lane, 'heckle'), mouth);
  assert.equal(mouth.visible, true);
  assert.equal(cast.soapbox.retort(next.uid), 'M’TEETH!');
  assert.ok(mouth.x > 50 && mouth.x < 210);
  cast.clear();
  assert.equal(mouth.destroyed, true);
});

void test('an active SPECIAL or a full lane silences the podium until it has room to speak', (t) => {
  const { s, lane, cast, draw } = debate(t);
  const guest = marchingSheep(s, 1, 1);
  guest.actor = 'duty';
  s.meter.special = { id: 'orbital', startTick: 1, caught: [], atHit: 5 };
  draw(0.26);
  assert.equal(lane.getChildByLabel('heckle'), null);
  delete s.meter.special;
  for (let i = 0; i < 6; i += 1) marchingSheep(s, 2 + i / 8, -1);
  draw(0.31);
  assert.equal(lane.getChildByLabel('heckle'), null);
  s.enemies.splice(1);
  draw(0.42);
  assert.equal(cast.soapbox.retort(guest.uid), 'YOU PAID.');
});
