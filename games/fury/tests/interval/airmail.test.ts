import assert from 'node:assert/strict';
import test, { type TestContext } from 'node:test';
import { standardRoute } from '../../src/sim/content/realms';
import { Flyby } from '../../src/view/arena/flyby';
import { BANNER_PILOT } from '../../src/view/players/program';
import { Litter } from '../../src/view/arena/litter';
import { Windmill } from '../../src/view/scenery/windmill';
import { standsLayout } from '../controls/stand-fixture';
import { closeToPin, pieceOfShowground } from '../scenery/box-seat';
import { letteringCanvas } from '../support/lettering';
import { theatre } from '../support/theatre';

async function sky(t: TestContext, draw = 0.68) {
  letteringCanvas(t);
  const art = theatre(t);
  await Promise.all([art.prepareCommon(), art.load(BANNER_PILOT)]);
  const world = new Litter().view;
  const air = new Litter().view;
  const pilot = new Flyby(art, () => draw);
  world.addChild(air);
  air.addChild(pilot.view);
  let time = 0;
  let layout = standsLayout(320, 568);
  const turn = (width: number, height: number) => {
    layout = standsLayout(width, height);
  };
  const step = (dt: number) => {
    time += dt;
    pilot.update(dt, time, layout);
  };
  const spitOut = () => {
    step(0.82);
    assert.equal(pilot.view.visible, false);
    pilot.release(layout);
    step(0.24);
    assert.equal(pilot.view.visible, true);
  };
  const part = (name: string) => pieceOfShowground(world, name);
  t.after(() => world.destroy({ children: true, context: true, style: true }));
  return { world, art, air, pilot, turn, step, spitOut, part };
}

void test('a travelling pelican beats both wings, stays still on pause and keeps the rope on its moving rump', async (t) => {
  const { pilot, part, step } = await sky(t);
  step(6.95);
  assert.equal(pilot.view.visible, false);
  step(0.06);
  for (let i = 0; i < 6; i++) step(1);
  const bird = part('air freight');
  const hitch = part('tow hitch');
  const rope = part('air mail');
  const main = part('banner');
  assert.equal(pilot.view.visible, true);
  assert.ok(main.getGlobalPosition().x < bird.getGlobalPosition().x);
  const y = hitch.y;
  step(0.076);
  assert.notEqual(hitch.y, y);
  for (let i = 0; i < 8; i++) {
    step(1 / 24);
    const toe = hitch.getGlobalPosition();
    const tied = rope.getGlobalPosition();
    closeToPin(tied.x, toe.x);
    closeToPin(tied.y, toe.y);
  }
  const rest = hitch.getGlobalPosition();
  step(0);
  assert.deepEqual(hitch.getGlobalPosition(), rest);
});

void test('the ad catches a transformed axle, winds shorter across a rotation and remains with the tower after the bird escapes', async (t) => {
  const { art, world, part, pilot, step, turn } = await sky(t, 0.25);
  await art.prepareStop(standardRoute(), 0);
  const mill = new Windmill(art);
  world.addChild(mill.view);
  mill.fit(1368, 912, 0.4, 600);
  mill.view.scale.set(0.33);
  mill.view.position.set(-75, 20);
  pilot.reel(mill.axle);
  step(0.53);
  const coil = part('spooled ad');
  const offer = part('banner');
  const caught = offer.scale.x;
  assert.equal(coil.visible, true);
  assert.equal(part('bird panic').visible, true);
  for (const [w, h] of [
    [320, 568],
    [844, 390],
    [1280, 720],
  ] as const) {
    turn(w, h);
    mill.view.position.set(w * 0.33 - 208, h * 0.27 - 74);
    mill.view.rotation = 0.08;
    step(0.09);
    const spindle = mill.axle.getGlobalPosition();
    const paper = coil.getGlobalPosition();
    closeToPin(paper.x, spindle.x);
    closeToPin(paper.y, spindle.y);
  }
  turn(320, 568);
  mill.view.position.set(-75, 20);
  step(0.23);
  assert.ok(offer.scale.x < caught);
  step(0.19);
  assert.equal(part('air mail').visible, false);
  step(1.4);
  assert.equal(pilot.view.visible, false);
  assert.equal(coil.parent, mill.axle);
  mill.view.destroy({ children: true, context: true });
  assert.equal(coil.destroyed, true);
});

void test('a high axle catches the outer cord while the lettering stays under the score and out of the kick lane', async (t) => {
  const { pilot, turn, step, part, world } = await sky(t, 0.47);
  const hub = world.addChild(new Litter().view);
  pilot.reel(hub);
  step(0.45);
  for (const [w, h, x, y] of [
    [320, 568, 125, 186],
    [568, 320, 190, 68],
    [1280, 720, 429, 154],
  ] as const) {
    const layout = standsLayout(w, h);
    turn(w, h);
    hub.position.set(x, y);
    step(0.032);
    const bill = part('banner').getBounds();
    assert.ok(
      bill.minY >= Math.max(layout.board.bottom, layout.sky.bottom) - 1,
      w + 'x' + h + ' top ' + bill.minY,
    );
    assert.ok(bill.maxY < layout.lane, w + 'x' + h + ' bottom ' + bill.maxY);
    const spindle = part('spooled ad').getGlobalPosition();
    closeToPin(spindle.x, x);
    closeToPin(spindle.y, y);
  }
});

void test('the black hole spits out the same ad before its struggling pilot and the two fly backwards together', async (t) => {
  const { pilot, part, step, spitOut, turn, world } = await sky(t);
  const hole = world.addChild(new Litter().view);
  hole.position.set(252, 202);
  pilot.swallow(hole, 1);
  step(0.36);
  const carrier = part('air freight');
  const sign = part('banner');
  assert.equal(part('bird panic').visible, true);
  spitOut();
  assert.equal(part('air freight'), carrier);
  assert.equal(part('banner'), sign);
  assert.ok(sign.getGlobalPosition().x < carrier.getGlobalPosition().x);
  assert.ok(carrier.scale.x < 0);
  const x = carrier.getGlobalPosition().x;
  step(0.4);
  assert.ok(carrier.getGlobalPosition().x < x);
  turn(844, 390);
  step(0.05);
  assert.ok(sign.getGlobalPosition().x < carrier.getGlobalPosition().x);
  step(2.25);
  assert.equal(pilot.view.visible, false);
});

void test('the same sponsor survives a black hole but releases its lettering once when the flight ends', async (t) => {
  const { pilot, part, step, spitOut, world } = await sky(t, 0.55);
  pilot.swallow(world.addChild(new Litter().view), 1);
  step(0.36);
  const ink = part('banner').children.find((child) => 'text' in child);
  if (!ink || !('text' in ink)) assert.fail('missing ad');
  let releases = 0;
  ink.on('unload', () => releases++);
  assert.equal(ink.text, 'PLEASE STOP');
  spitOut();
  assert.equal(releases, 0);
  step(2.5);
  assert.equal(pilot.view.visible, false);
  assert.equal(releases, 1);
  pilot.clear();
  step(6.95);
  step(0.06);
  assert.equal(pilot.view.visible, true);
  assert.equal(ink.text, 'PLEASE STOP');
  assert.equal(releases, 1);
});

void test('replacing the disc mid-pull frees the old axle, ignores stale disposal and resets the next flight', async (t) => {
  const { pilot, part, step, world } = await sky(t);
  const pin = world.addChild(new Litter().view);
  const a = world.addChild(new Litter().view);
  const b = world.addChild(new Litter().view);
  pilot.reel(pin);
  step(0.63);
  const coil = part('spooled ad');
  pilot.swallow(a, -1);
  assert.equal(coil.destroyed, true);
  pilot.swallow(b, 1);
  pilot.sever(a);
  step(0.12);
  assert.equal(pilot.view.visible, true);
  pilot.sever(b);
  assert.equal(pilot.view.visible, false);
  step(6.91);
  assert.equal(pilot.view.visible, false);
  step(0.1);
  assert.equal(pilot.view.visible, true);
});
