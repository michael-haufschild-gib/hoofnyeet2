import assert from 'node:assert/strict';
import test from 'node:test';
import { venueAt } from '../../src/sim/content/venues';
import { Painting } from '../../src/view/scenery/painting';
import { shaderCanvas } from '../support/shader-canvas';
import { theatre } from '../support/theatre';
import type { paintGrid } from '../../src/view/scenery/paint-grid';
import { standardRoute } from '../../src/sim/content/realms';
import {
  costumePath,
  TOWER_PARTS,
  venuePainting,
  stageParts,
  stopArt,
  tinyScenery,
} from '../../src/view/players/program';
import { chargedWave, marchingSheep, playButtons } from '../combat/entrants';
import { mountShowground, pieceOfShowground, closeToPin } from './box-seat';

function paidShow() {
  const s = chargedWave();
  marchingSheep(s, 5, -1);
  playButtons(s, 'S');
  marchingSheep(s, s.time, 1);
  playButtons(s);
  return s;
}

void test('only the boar, diva and first Sun seats preload the last bell at the horizon', () => {
  const page = costumePath('lastbell');
  const levels = [];
  for (let level = 1; level <= 36; level++) {
    if (stageParts(level) === page) levels.push(level);
    assert.equal(
      stopArt(standardRoute(), level - 1).has(page),
      stageParts(level) === page,
    );
  }
  assert.deepEqual(levels, [9, 10, 12]);
  assert.equal(tinyScenery(page), true);
});

void test('a paid quake jams the snout into the crater once before four legs rain into one fossil', async (t) => {
  const { paper, view, frame } = await mountShowground(t, 8);
  const head = pieceOfShowground(view, 'pork plug');
  const chest = pieceOfShowground(view, 'sneeze cage');
  frame(1);
  assert.equal(head.visible, false);
  const paid = paidShow();
  paper.react(paid);
  frame(1.8);
  const stuck = head.toGlobal({ x: 0, y: 0 });
  assert.equal(head.visible, true);
  assert.equal(chest.visible, false);
  paper.react(paid);
  frame(2.1);
  const rest = head.toGlobal({ x: 0, y: 0 });
  closeToPin(stuck.x, rest.x);
  frame(3.5);
  assert.equal(chest.visible, true);
  const peak = chest.y;
  frame(4.5);
  assert.ok(chest.y > peak + 40);
  assert.equal(
    view.getChildrenByLabel('pig shin', true).filter((v) => v.visible).length,
    4,
  );
  const before = head.y;
  paper.kick(1);
  frame(4.6);
  assert.ok(head.y < before - 5);
});

void test('both legs swing the ram clapper but only the diva takes the falling chandelier', async (t) => {
  const { paper, view, rig, rival, frame, world, fit } = await mountShowground(
    t,
    9,
  );
  frame(1);
  paper.react(paidShow());
  frame(2);
  const ram = pieceOfShowground(view, 'ram clapper');
  const bell = pieceOfShowground(view, 'bell cradle');
  const rest = bell.rotation;
  assert.equal(ram.visible, true);
  paper.kick(-1);
  frame(2.1);
  assert.ok(bell.rotation < rest - 0.1);
  paper.kick(1);
  frame(2.28);
  assert.ok(bell.rotation > rest + 0.1);
  const { body, draw } = rival();
  assert.equal(rig.finish('boar', body, world), undefined);
  frame(2.99);
  const shards = rig.flight.getChildrenByLabel('broken crystal', true);
  assert.equal(shards.length, 2);
  const seam = pieceOfShowground(rig.flight, 'broken crystal');
  assert.ok(Math.abs(seam.rotation) > 0.3);
  fit(1280, 720);
  world.rotation = -0.013;
  draw();
  frame(3.33);
  const head = pieceOfShowground(body, 'face').toGlobal({ x: 0, y: -38 });
  const rim = pieceOfShowground(rig.flight, 'opera wreck').toGlobal({
    x: 0,
    y: 0,
  });
  closeToPin(head.x, rim.x);
  closeToPin(head.y, rim.y);
});

void test('the first clock jams its escapement, sends the minute hand backwards and tosses the breakfast from the live pan', async (t) => {
  const { paper, view, rig, rival, frame, world } = await mountShowground(
    t,
    11,
  );
  const hand = pieceOfShowground(paper.view, 'minute-shaft');
  frame(1);
  const start = hand.rotation;
  frame(1.1);
  assert.ok(hand.rotation > start);
  paper.react(paidShow());
  frame(2.1);
  const rear = hand.rotation;
  paper.kick(-1);
  frame(2.4);
  assert.ok(hand.rotation < rear - 0.16);
  const pup = pieceOfShowground(view, 'reverse poodle');
  assert.equal(pup.visible, true);
  const { body } = rival();
  frame(4.1);
  const yolk = pieceOfShowground(rig.flight, 'eye over easy');
  const pan = pieceOfShowground(body, 'pan').toGlobal({ x: 87, y: -14 });
  const served = pieceOfShowground(rig.flight, 'hot plate').toGlobal({
    x: 0,
    y: 0,
  });
  closeToPin(pan.x, served.x);
  closeToPin(pan.y, served.y);
  assert.equal(yolk.visible, true);
  assert.equal(pup.visible, false);
  const delay = rig.finish('sun', body, world);
  assert.ok(delay && delay > 0.19);
  frame(4.2);
  assert.ok(Math.abs(yolk.rotation) > 0.3);
  frame(4.56);
  assert.equal(yolk.visible, false);
});

void test('the four running fossils keep both ends of each knee together and land their toes on the ridge', async (t) => {
  const { paper, view, frame } = await mountShowground(t, 8);
  frame(0);
  paper.react(paidShow());
  frame(3.54);
  const legs = view.getChildrenByLabel('pig shin', true);
  assert.equal(legs.length, 4);
  for (let i = 0; i < legs.length; i++) {
    const leg = legs[i];
    if (!leg) throw new Error('Missing fossil');
    const upper = pieceOfShowground(leg, 'femur');
    const foot = pieceOfShowground(leg, 'foot');
    const ground = i < 2 ? 91 : 99;
    let planted = 0;
    let above = 0;
    for (let tick = 0; tick < 75; tick++) {
      frame(4 + (i * 75 + tick) / 60);
      const top = upper.toGlobal({ x: -52, y: 25 });
      const knee = foot.toGlobal({ x: 0, y: 0 });
      closeToPin(top.x, knee.x);
      closeToPin(top.y, knee.y);
      const toe = view.toLocal({ x: -20, y: 85 }, foot);
      if (Math.abs(toe.y - ground) < 0.001) planted++;
      if (toe.y < ground - 12) above++;
      assert.ok(toe.y <= ground + 0.001);
    }
    assert.ok(planted > 10);
    assert.ok(above > 8);
  }
});

void test('a lethal opening return waits for the heel, breaks the fixture once and retires every flying crystal before clearing', async (t) => {
  const { rig, world, rival, frame } = await mountShowground(t, 9);
  frame(1);
  const { body } = rival();
  const span = rig.finish('diva', body, world);
  assert.ok(span && span > 1.6 && span < 2.2);
  frame(1.98);
  assert.equal(rig.flight.getChildrenByLabel('broken crystal', true).length, 0);
  frame(2.69);
  const pieces = rig.flight.getChildrenByLabel('shower of diamonds', true);
  assert.equal(pieces.filter((c) => c.visible).length, 7);
  frame(3.16);
  assert.equal(pieces.filter((c) => c.visible).length, 0);
  assert.equal(pieceOfShowground(rig.flight, 'opera wreck').visible, false);
});

void test('the reversing chain clears the Sun on desktop and keeps one batch above the lane on rotation', async (t) => {
  const { paper, view, frame, fit } = await mountShowground(t, 11);
  const path = pieceOfShowground(view, 'time clock').children.find(
    (c): c is ReturnType<typeof paintGrid> =>
      c.label === 'return chain' && 'geometry' in c,
  );
  if (!path) throw new Error('Missing chain');
  const points = path.geometry.positions;
  assert.equal(points.length, 20 * 8);
  frame(0);
  paper.react(paidShow());
  let time = 1;
  for (const [width, height] of [
    [1280, 720],
    [844, 390],
    [320, 568],
    [390, 844],
  ] as const) {
    const layout = fit(width, height);
    paper.kick(-1);
    paper.kick(1);
    frame(time);
    time += 0.19;
    assert.equal(path.geometry.positions, points);
    for (let i = 0; i < points.length; i += 2) {
      const pin = path.toGlobal({ x: points[i] ?? 0, y: points[i + 1] ?? 0 });
      assert.ok(pin.y > 0 && pin.y < layout.lane);
      const safe = width > height ? 0.624 : 0.31;
      assert.ok(pin.x > width * safe && pin.x < width);
    }
  }
});

void test('a hoisted ridge stays behind the crowd through a camera roll and has left before the next sky arrives', async (t) => {
  const { view, world, rival, frame } = await mountShowground(t, 8);
  frame(0.2);
  const ridge = pieceOfShowground(view, 'fossil ridge');
  const { s, draw } = rival();
  assert.equal(world.children[0], ridge);
  world.rotation = 0.024;
  frame(2);
  const start = ridge.toGlobal({ x: 31, y: 8 });
  const printed = view.toGlobal({ x: 31, y: 8 });
  closeToPin(start.x, printed.x);
  closeToPin(start.y, printed.y);
  s.phase = 'travel';
  s.since = s.time;
  s.time += 0.8;
  draw();
  frame(2.8);
  const mid = ridge.toGlobal({ x: 31, y: 8 });
  assert.ok(mid.x < start.x - 190);
  assert.equal(ridge.visible, true);
  s.time += 0.85;
  draw();
  frame(3.65);
  assert.equal(ridge.visible, false);
});

void test('the first Sun keeps its breakfast and clock through two preloads until its sky has left', async (t) => {
  shaderCanvas(t);
  const art = theatre(t, 1536, 1024);
  const route = standardRoute();
  await art.prepareCommon();
  await art.prepareStop(route, 11);
  const venue = venueAt(route, 11);
  const sky = new Painting(art.get(venuePainting(venue)), art, venue, 0);
  const rig = sky.racket;
  if (!rig) throw new Error('Missing hot plate');
  const queue = pieceOfShowground(sky.view, 'clock queue');
  const egg = art.cutout('lastbell', 9);
  const clock = art.get(TOWER_PARTS);
  const pan = art.headliner('sun')[2];
  if (!pan) throw new Error('Missing pan');
  sky.fit(390, 491, 377);
  sky.place(0, 1, 0);
  sky.react(paidShow());
  await art.prepareStop(route, 12);
  art.keepTrip(route, 11);
  await art.prepareStop(route, 13);
  sky.place(0, 3, 0);
  assert.deepEqual(
    [egg.destroyed, clock.destroyed, pan.destroyed],
    [false, false, false],
  );
  sky.view.destroy({ children: true, context: true });
  assert.equal(queue.destroyed, true);
  assert.equal(rig.flight.destroyed, true);
  assert.equal(egg.destroyed, false);
  art.keepTrip(route, 12);
  assert.equal(egg.destroyed, true);
  assert.equal(clock.destroyed, true);
});
