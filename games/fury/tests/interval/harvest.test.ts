import assert from 'node:assert/strict';
import test, { type TestContext } from 'node:test';
import { commandShow } from '../../src/sim/types/command';
import { fireSpecial } from '../../src/sim/combat/special';
import type { FuryAction } from '../../src/sim/def';
import { Litter } from '../../src/view/arena/litter';
import { Flyby } from '../../src/view/arena/flyby';
import { letteringCanvas } from '../support/lettering';
import { Milepost } from '../../src/view/arena/milepost';
import { Radar } from '../../src/view/arena/radar';
import { Harvest } from '../../src/view/farm/harvest';
import { Windmill } from '../../src/view/scenery/windmill';
import type { Show } from '../../src/view/show';
import { marchingSheep } from '../combat/entrants';
import { fenceSeats, standsLayout } from '../controls/stand-fixture';

async function farm(t: TestContext, hits = 0) {
  const { art, s, play, stage, row } = await fenceSeats(t, hits);
  await art.prepareStop(s.route, 0);
  const root = new Litter().view;
  const air = new Litter().view;
  const screen = new Litter().view;
  const mill = new Windmill(art);
  const flyby = new Flyby(art, () => 0.2);
  air.addChild(flyby.view);
  const radar = new Radar(art, () => 0.2);
  const sounds: string[] = [];
  const notes: string[] = [];
  radar.onTicket = (speed, text) => notes.push(speed + ' ' + text);
  root.addChild(mill.view, air, screen);
  stage.back.addChild(radar.view);
  const scene = { ...stage, air, screen };
  const show = {
    stage: scene,
    front: row,
    art,
    pony: { bodyX: 5, bodyY: -58 },
    arena: { radar, flyby },
    cues: { play: (name: string) => sounds.push(name) },
  } as unknown as Show;
  const harvest = new Harvest(show, mill);
  mill.fit(1368, 912, 0.65, 500);
  const seek = (time: number) => {
    mill.frame(time);
    harvest.frame(show, time);
  };
  const step = (...actions: FuryAction[]) => {
    const events = play(...actions);
    if (events.length) harvest.read(show, s, events);
    radar.update(s.time, 1 / 120, 0);
    seek(s.time);
    return events;
  };
  const place = (label: string) => {
    const view =
      stage.decor.getChildByLabel(label, true) ??
      stage.fx.getChildByLabel(label, true) ??
      root.getChildByLabel(label, true);
    if (!view) throw new Error('Missing ' + label);
    return view;
  };
  t.after(() => {
    if (!mill.view.destroyed) harvest.dispose();
    root.destroy({ children: true, context: true, style: true });
  });
  return {
    s,
    stage: scene,
    place,
    mill,
    seek,
    step,
    harvest,
    sounds,
    radar,
    notes,
  };
}

void test('a GOOD on the first sheep spins the cloth one quarter turn and a later swing sprays forty teeth exactly once', async (t) => {
  const { s, mill, seek, step, place, sounds } = await farm(t);
  marchingSheep(s, 0.105, -1);
  seek(0);
  const first = mill.rotor.rotation;
  const events = step('L');
  assert.ok(events.some((e) => e.type === 'hit' && e.grade === 'good'));
  for (let i = 0; i < 70; i++) step();
  assert.ok(Math.abs(mill.rotor.rotation - first + Math.PI / 2) < 0.0001);
  assert.equal(place('hoofprint').visible, true);
  assert.equal(place('the good teeth').visible, true);
  assert.equal(place('the getaway').children.length, 4);
  const smile = place('dental work');
  assert.equal(smile.children.filter((x) => x.visible).length, 1);
  step('R');
  for (let i = 0; i < 6; i++) step();
  assert.equal(smile.children.filter((x) => x.visible).length, 41);
  assert.equal(place('the real teeth').visible, true);
  assert.deepEqual(sounds, ['veneers']);
  for (let i = 0; i < 84; i++) step();
  assert.equal(smile.visible, false);
  assert.deepEqual(sounds, ['veneers']);
});

void test('the cat claps and presents the sheep without wrenching either sleeve off its wrist', async (t) => {
  const { s, step, place } = await farm(t, 20);
  marchingSheep(s, 0, 1);
  step('S');
  const shoulders = place('barn cat').getChildrenByLabel('shoulder');
  assert.equal(shoulders.length, 2);
  const arms = shoulders.map((part) => {
    const sleeve = part.getChildByLabel('sleeve');
    const hand = part.getChildByLabel('black cat hand');
    const open = hand?.getChildByLabel('open palm');
    const cuff = hand?.getChildByLabel('gold cuff');
    if (!sleeve || !cuff || !open) throw new Error('missing cat arm');
    return { sleeve, cuff, open, turn: sleeve.rotation };
  });
  for (let tick = 1; tick <= 96; tick++) {
    step();
    for (const arm of arms) {
      const { sleeve, cuff, open } = arm;
      assert.ok(
        Math.abs(sleeve.rotation - arm.turn) < 0.13,
        'wrist flipped at ' + tick,
      );
      arm.turn = sleeve.rotation;
      const hem = sleeve.toGlobal({ x: 105, y: 0 });
      const wrist = cuff.getGlobalPosition();
      assert.ok(
        Math.hypot(hem.x - wrist.x, hem.y - wrist.y) < 0.01,
        'sleeve slipped at ' + tick,
      );
      if (open.visible) assert.ok(open.scale.x > 0.4);
    }
  }
  assert.equal(place('sheep print').visible, true);
});

void test('the busier launch takes the real rotor once and the other post still bowls its own sheep', async (t) => {
  const { s, mill, step, stage, place, sounds, seek } = await farm(t, 20);
  const left = marchingSheep(s, 0, -1);
  const right = marchingSheep(s, 0, 1);
  marchingSheep(s, 0.63, 1);
  marchingSheep(s, 0.92, 1);
  const opened = step('S');
  const launches = opened.flatMap((e) => (e.type === 'launch' ? [e.uid] : []));
  assert.deepEqual(launches, [right.uid, left.uid]);
  assert.equal(mill.rotor.parent, place('runaway mill'));
  assert.equal(mill.hen.bird.parent, place('chicken cannon'));
  assert.equal(mill.hen.view.visible, false);
  const poles = stage.fx.getChildrenByLabel('drive contact', true);
  assert.deepEqual(
    poles.map((p) => p.visible),
    [false, true],
  );
  for (let i = 0; i < 15; i++) step();
  assert.ok(mill.rotor.x > 0);
  stage.layout = standsLayout(844, 390);
  for (let i = 0; i < 24; i++) step();
  seek(s.time);
  assert.deepEqual(sounds, ['axle', 'applause']);
  const [a, b] = stage.air.getChildrenByLabel('black cat hand', true);
  if (!a || !b) throw new Error('lost a hand');
  assert.ok(
    Math.abs(a.getGlobalPosition().x - b.getGlobalPosition().x) <
      stage.layout.width * 0.09,
  );
  for (let i = 0; i < 46; i++) step();
  assert.equal(place('sheep print').visible, true);
  assert.equal(stage.air.getChildrenByLabel('still kicking', true).length, 8);
  assert.equal(s.tally.lastSpecial?.uses, 1);
  assert.deepEqual(sounds, ['axle', 'applause']);
  seek(1.9);
  assert.equal(place('runaway mill').visible, false);
  assert.equal(place('barn cat').visible, false);
});

void test('a missed Assquake leaves the mill intact and both hands clean without spending a charge', async (t) => {
  const { s, mill, step, place } = await farm(t, 20);
  step('S');
  for (let i = 0; i < 87; i++) step();
  assert.equal(mill.rotor.parent, mill.axle);
  assert.equal(place('sheep print').visible, false);
  assert.equal(place('chicken cannon').visible, false);
  assert.equal(s.tally.lastSpecial, undefined);
});

void test('the leaving sign drives the speed trap below the performers while its foot stays planted on the moving track', async (t) => {
  letteringCanvas(t);
  const { radar } = await farm(t);
  const board = new Milepost();
  t.after(() =>
    board.view.destroy({ children: true, context: true, style: true }),
  );
  const layout = standsLayout(320, 568);
  const frame = (dt: number, scroll = 0) => {
    const lift = board.update(dt, scroll, layout);
    radar.update(3, dt, scroll, lift);
  };
  frame(0);
  const width = radar.head.width;
  assert.equal(radar.head.y, -196);
  board.raise('The Egg Wash', 370, 182);
  frame(0.06);
  assert.ok(radar.head.y > -196 && radar.head.y < -140);
  frame(0.75);
  const y = radar.head.y;
  assert.ok(y >= -130 && y <= -115);
  assert.equal(radar.head.width, width);
  assert.ok(radar.head.getBounds().minY >= -168);
  const foot = radar.view.children[0]?.getBounds().maxY;
  assert.equal(foot, 0);
  frame(0, 57);
  assert.equal(radar.head.y, y);
  assert.equal(radar.view.x, 125);
  board.clear();
  frame(0);
  assert.equal(radar.head.y, -196);
  assert.equal(radar.view.x, 182);
});

void test('ordinary kicks tear the mill down on the last kill and send the perched hen through the live speed camera', async (t) => {
  const { s, mill, step, place, sounds, notes, radar, stage } = await farm(t);
  s.enemies.length = 0;
  marchingSheep(s, 0, -1);
  step('L');
  assert.equal(s.phase, 'lull');
  assert.equal(place('runaway mill').visible, true);
  for (let i = 0; i < 150; i++) step();
  assert.equal(s.wave, 1);
  assert.equal(mill.hen.bird.x, 5);
  assert.equal(mill.hen.bird.y, -102);
  const wing = mill.hen.bird.children[1];
  const turn = wing?.rotation;
  step('R');
  assert.equal(stage.air.getChildrenByLabel('spooled ad', true).length, 0);
  for (let i = 0; i < 24; i++) step();
  const coil = place('spooled ad');
  assert.notEqual(wing?.rotation, turn);
  assert.deepEqual(notes, ['1,024 KM/H POULTRY IN MOTION']);
  assert.equal(sounds.filter((id) => id === 'axle').length, 1);
  assert.equal(sounds.filter((id) => id === 'scold-glass').length, 1);
  for (let i = 0; i < 120; i++) step();
  assert.equal(place('chicken cannon').visible, false);
  assert.equal(place('spooled ad'), coil);
  assert.equal(radar.head.x, 0);
  assert.equal(radar.head.y, -196);
});

void test('leaving the Farm in mid flight retires both borrowed props and every glass piece', async (t) => {
  const { s, step, stage, place, harvest, mill } = await farm(t, 20);
  marchingSheep(s, 0, 1);
  step('S');
  const glass = place('dental work');
  const hand = place('black cat hand');
  harvest.dispose();
  assert.equal(mill.rotor.destroyed, true);
  assert.equal(mill.hen.bird.destroyed, true);
  assert.equal(glass.destroyed, true);
  assert.equal(hand.destroyed, true);
  assert.equal(stage.decor.getChildByLabel('runaway mill'), null);
  mill.view.destroy({ children: true, context: true });
});

void test('four victims of the same POWER stomp wind the farm once and leave the hen on the axle', async (t) => {
  const { s, mill, step, sounds } = await farm(t);
  fireSpecial(s, 0, { code: 'LLRR.LLR', side: -1 });
  const impact = commandShow('LLRR.LLR').ticks - 1;
  for (let tick = 1; tick < impact; tick++) step();
  assert.equal(mill.driven, false);
  const before = mill.rotor.rotation;
  for (let i = 0; i < 4; i++) marchingSheep(s, s.time, -1).wait = true;
  const hit = step();
  assert.equal(hit.filter((e) => e.type === 'hit' && e.footwork).length, 4);
  assert.equal(mill.driven, true);
  for (let i = 0; i < 70; i++) step();
  assert.ok(Math.abs(mill.rotor.rotation - before + Math.PI / 2) < 1e-5);
  assert.equal(mill.rotor.parent, mill.axle);
  assert.deepEqual(sounds, []);
});
