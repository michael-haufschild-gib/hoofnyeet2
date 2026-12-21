import assert from 'node:assert/strict';
import test, { type TestContext } from 'node:test';
import { specialCharge } from '../../../src/sim/combat/charge';
import { venueAt } from '../../../src/sim/content/venues';
import { STEP } from '../../../src/sim/tuning';
import { venuePainting } from '../../../src/view/players/program';
import { Painting } from '../../../src/view/scenery/painting';
import { lessonWave, marchingSheep, playButtons } from '../../combat/entrants';
import { theatre } from '../../support/theatre';
import { closeToPin, pieceOfShowground } from '../box-seat';
import { hangPainting, midwayScene } from '../workshop';

async function stage(t: TestContext, level: number) {
  const s = lessonWave(level);
  s.wave = 1;
  const art = theatre(t, 1368, 912);
  await art.prepareStop(s.route, s.stop);
  const venue = venueAt(s.route, s.stop);
  const painting = new Painting(art.get(venuePainting(venue)), art, venue, 0);
  const fit = hangPainting(t, painting);
  painting.place(0, 0, 3);
  const find = (label: string) => pieceOfShowground(painting.view, label);
  return { s, painting, fit, find };
}

for (const bank of [9, 10]) {
  void test(`the friars credit one tug when the final kick clears wave two from ${bank} banked kicks`, async (t) => {
    const { s, painting, find } = await stage(t, 11);
    const choir = find('gut flora');
    const eye = pieceOfShowground(choir, 'eye');
    s.tally.hits = bank;
    marchingSheep(s, s.time, 1);
    const events = playButtons(s, 'R');
    assert.deepEqual([s.phase, s.wave, specialCharge(s)], ['lull', 2, 10]);
    painting.read(s, events);
    painting.react(s);
    painting.place(0, 0.4, 3);
    assert.equal(choir.visible, false);
    for (const time of [0.82, 1.25]) {
      painting.react(s);
      painting.place(0, time, 3);
      assert.equal(choir.visible, true);
      assert.equal(choir.scale.x, 1);
      closeToPin(eye.rotation - 0.17 * Math.cos(6 * time), 1);
    }
  });
}

for (const [wave, bank] of [
  [0, 10],
  [1, 8],
] as const) {
  void test(`Lower Intestina leaves the knot closed after wave ${wave + 1} ends from ${bank} banked kicks`, async (t) => {
    const { s, painting, find } = await stage(t, 11);
    s.wave = wave;
    s.tally.hits = bank;
    marchingSheep(s, s.time, -1);
    painting.read(s, playButtons(s, 'L'));
    assert.equal(s.phase, 'lull');
    painting.react(s);
    painting.place(0, 2, 3);
    assert.equal(find('gut flora').visible, false);
  });
}

void test('the ninth landed diner kick springs the pinned waiter from his own tray after a miss leaves him trapped', async (t) => {
  const { s, painting, find } = await stage(t, 20);
  const pickle = find('pickle');
  const tray = find('tray');
  const hinge = find('cloche hinge');
  const cart = find('waiter');
  marchingSheep(s, 12, -1);
  const kick = (at: number, hit: boolean) => {
    while (s.step < at) painting.read(s, playButtons(s));
    painting.place(0, at * STEP, 3);
    if (hit) marchingSheep(s, s.time, 1);
    const events = playButtons(s, 'R');
    const stroke = events.find((e) => e.type === 'kick');
    if (!stroke) throw new Error('Missing right kick');
    assert.equal(stroke.side, 1);
    assert.equal(stroke.d > 0, hit);
    painting.read(s, events);
    painting.react(s);
  };
  for (let i = 0; i < 8; i++) {
    kick(60 * i, true);
    painting.place(0, i * 0.5 + 0.17, 3);
    if (i === 2) assert.ok(pickle.scale.y < 0.55);
  }
  assert.ok(hinge.rotation > -0.09);
  assert.ok(pickle.scale.y > 0.66);
  kick(510, false);
  painting.place(0, 4.95, 3);
  assert.ok(hinge.rotation < -0.18);
  assert.ok(pickle.scale.y < 0.24);
  assert.equal(pickle.y, tray.y);
  kick(600, true);
  painting.place(0, 5.1, 3);
  closeToPin(pickle.getGlobalPosition().y, tray.getGlobalPosition().y);
  const start = tray.getGlobalPosition();
  painting.place(0, 5.69, 3);
  assert.ok(hinge.rotation > 0.25);
  assert.ok(tray.getGlobalPosition().y < start.y - 20);
  assert.ok(pickle.getGlobalPosition().y < start.y - 65);
  assert.ok(pickle.scale.y > 1.2);
  assert.ok(Math.cos(pickle.rotation) < -0.95);
  for (const time of [7, 14.36]) {
    painting.place(0, time, 3);
    assert.equal(cart.visible, true);
    assert.ok(cart.x > 940);
    assert.ok(cart.y + tray.y < 518);
    assert.equal(pickle.y, tray.y);
    assert.ok(pickle.scale.y >= 1);
    assert.ok(hinge.rotation > 0);
  }
});

void test('a hidden diner mirror catches the same somersault when a pair trips the spring and later kicks cannot restart it', (t) => {
  const live = midwayScene(t, 20);
  const mirror = midwayScene(t, 20);
  mirror.rig.view.scale.x *= -1;
  mirror.rig.view.x = mirror.plate.width;
  for (const { rig } of [live, mirror]) {
    rig.kick(0.5, -1);
    rig.wreck(1);
    for (let i = 0; i < 7; i++) rig.kick(1.2 + 0.1 * i, 1);
    rig.kick(4, -1);
    rig.kick(4, 1);
  }
  live.frame(4.31);
  live.rig.kick(4.5, -1);
  mirror.rig.kick(4.5, -1);
  live.frame(4.69);
  mirror.rig.frame(4.69, 0, 0.58, 0);
  const left = live.find('pickle');
  const right = mirror.find('pickle');
  assert.ok(Math.cos(right.rotation) < -0.95);
  for (const point of [
    { x: 34, y: 62 },
    { x: 20, y: 8 },
  ]) {
    const a = left.toGlobal(point);
    const b = right.toGlobal(point);
    closeToPin(a.x + b.x, mirror.plate.width);
    closeToPin(a.y, b.y);
  }
  live.frame(5.95);
  const landed = left.getGlobalPosition();
  live.rig.kick(6, 1);
  live.frame(6.17);
  assert.ok(left.getGlobalPosition().y < landed.y - 8);
  live.frame(6.69);
  assert.equal(left.y, live.find('tray').y);
  assert.ok(Math.cos(left.rotation) > 0.99);
});

void test('the airborne pickle clears the score and lane through a short landscape turn without moving the hinge', async (t) => {
  const { s, painting, fit, find } = await stage(t, 20);
  const pickle = find('pickle');
  const hinge = find('cloche hinge');
  marchingSheep(s, s.time, 1);
  marchingSheep(s, 12, -1);
  painting.read(s, playButtons(s, 'S'));
  painting.react(s);
  assert.equal(s.tally.lastSpecial?.uses, 1);
  for (let i = 0; i < 9; i++) {
    painting.place(0, 1 + i * 0.25, 3);
    painting.kick(i % 2 === 0 ? -1 : 1);
  }
  const anchor = { x: 1411, y: 420 };
  for (const [width, height] of [
    [320, 568],
    [568, 320],
    [844, 390],
    [1280, 720],
    [2280, 720],
  ] as const) {
    const { lane, board, sky, ui } = fit(width, height);
    painting.place(0, 3, 3);
    const hub = hinge.toGlobal(anchor);
    for (let i = 0; i <= 48; i++) {
      painting.place(0, 3 + i / 30, i % 2 === 0 ? 0 : 3);
      const bounds = pickle.getBounds();
      assert.ok(bounds.minY > board.numbersY + 11 * ui, width + ' at ' + i);
      assert.ok(bounds.maxY < lane);
      assert.ok(bounds.minX > 0 && bounds.maxX < width);
      if (i === 21 || i === 48) {
        const hat = pickle.toGlobal({ x: 21, y: 4 });
        const shoe = pickle.toGlobal({ x: 21, y: 63 });
        const tall = Math.hypot(hat.x - shoe.x, hat.y - shoe.y);
        const minimum = height > width ? 50 : 28;
        assert.ok(
          tall > minimum + (i === 21 ? 10 : 0),
          width + ' at ' + i + ': ' + tall,
        );
        assert.ok(bounds.minX > board.left + 177 * sky.signScale);
      }
      closeToPin(hinge.toGlobal(anchor).x, hub.x);
      closeToPin(hinge.toGlobal(anchor).y, hub.y);
    }
  }
});
