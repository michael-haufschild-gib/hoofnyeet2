import { mountPainting } from './workshop';
import assert from 'node:assert/strict';
import test, { before, type TestContext } from 'node:test';
import { standardRoute } from '../../src/sim/content/realms';
import { venueAt } from '../../src/sim/content/venues';
import { Headliner } from '../../src/view/headliners/headliner';
import {
  costumePath,
  DUCK_FLOAT,
  stageParts,
  venuePainting,
} from '../../src/view/players/program';
import { Waterworks, waterReady } from '../../src/view/scenery/water';
import type { paintGrid } from '../../src/view/scenery/paint-grid';
import { fitLayout } from '../../src/view/stage';
import { bossBout } from '../combat/late-cast';
import { theatre } from '../support/theatre';
import { bookCompany } from '../../src/view/openers/booking';

before(() => bookCompany());

const ROUTE = standardRoute();
const PAGE = costumePath('ringpull');

function node(view: Waterworks['view'], label: string) {
  const found = view.getChildByLabel(label, true);
  if (!found) throw new Error('Missing ' + label);
  return found;
}

async function pool(t: TestContext, stop: 5 | 6 | 10) {
  const size = stop === 5 ? 1536 : 1368;
  const art = theatre(t, size, (size * 2) / 3);
  const place = venueAt(ROUTE, stop);
  assert.equal(waterReady(place.level, art), false);
  await Promise.all([art.prepareCommon(), art.prepareStop(ROUTE, stop)]);
  assert.equal(stageParts(place.level), PAGE);
  assert.equal(waterReady(place.level, art), true);
  const picture = art.get(venuePainting(place));
  const scene = new Waterworks(
    stop === 5 ? 'afterlife' : stop === 6 ? 'reef' : 'gut',
    picture,
    stop === 5 ? art.get(DUCK_FLOAT) : undefined,
    art,
  );
  t.after(() => {
    if (!scene.view.destroyed)
      scene.view.destroy({ children: true, context: true });
  });
  const part = (label: string) => node(scene.view, label);
  const at = (time: number) => scene.frame(time, 3, 0.65, 0);
  return { scene, art, part, at };
}

void test('a kick before the pool breaks leaves one swimmer and the first paid impact pitches two divers through opposite sides of the ring', async (t) => {
  const { scene, part, at } = await pool(t, 5);
  const skull = part('borrowed skull');
  const sheet = part('the thinner swimmer');
  const rim = part('near rim');
  const far = part('far rim');
  scene.kick(0.15, -1);
  at(1);
  assert.equal(skull.visible, false);
  assert.equal(part('lifeguard panic').visible, false);
  scene.wreck(1.1);
  at(1.52);
  assert.ok(skull.x < rim.x - 62 && sheet.x > rim.x + 127);
  assert.equal(skull.visible, true);
  at(2.25);
  assert.ok(skull.x < rim.x && sheet.x > rim.x);
  assert.equal(rim.x, far.x);
  assert.equal(rim.rotation, far.rotation);
  assert.equal(part('wrong end').visible, false);
  at(5);
  assert.equal(part('lifeguard panic').visible, false);
  scene.kick(5, 1);
  at(5 + 6 * 0.061 + 0.73 * 0.28);
  assert.ok(Math.abs(skull.x - rim.x) < 0.01);
  const guard = part('swimming instructor');
  at(6.7);
  assert.equal(skull.x, guard.x + 4);
  const helmet = skull.y - guard.y;
  assert.equal(helmet, -27);
  assert.equal(part('lifeguard panic').visible, true);
  assert.equal(part('wrong end').visible, true);
  scene.wreck(8);
  scene.kick(8, -1);
  at(8.1);
  assert.ok(skull.y - guard.y < helmet - 16);
  assert.equal(part('wrong end').visible, true);
});

void test('the reef plunger keeps a fixed seal while both legs pump the handle, the swimmers sink and return upside down through the porcelain', async (t) => {
  const { scene, at, part, art } = await pool(t, 6);
  const seal = part('glass seal');
  const grip = part('grip');
  const swimmer = part('reef swimmer');
  const guest = node(swimmer, 'flustered fan');
  const rim = node(swimmer, 'near rim');
  at(1);
  assert.equal(seal.visible, false);
  scene.wreck(1);
  at(1.31);
  assert.equal(seal.visible, false);
  at(2.1);
  const x = grip.x;
  const latch = seal.x;
  assert.equal(seal.visible, true);
  assert.equal(rim.y, -13);
  assert.equal(Math.abs(guest.rotation), 0);
  scene.kick(2.1, 1);
  scene.kick(2.1, -1);
  at(2.193);
  assert.equal(seal.x, latch);
  assert.ok(grip.x > x + 38);
  at(2.74);
  assert.equal(swimmer.visible, false);
  assert.equal(part('flushed').visible, true);
  at(2.84);
  assert.equal(swimmer.visible, true);
  assert.ok(swimmer.x > 70 && swimmer.y < -128);
  at(3.32);
  const swimmers = scene.view.getChildrenByLabel('reef swimmer', true);
  assert.equal(swimmers.length, 3);
  for (const body of swimmers) {
    const [far, fan, near] = body.children;
    if (!far || !fan || !near) throw new Error('Missing swim ring');
    assert.equal(far.label, 'far rim');
    assert.equal(near.label, 'near rim');
    assert.equal(far.y, fan.y);
    assert.equal(near.y, fan.y);
    assert.equal(far.rotation, near.rotation);
    assert.equal(far.scale.y, near.scale.y);
    assert.ok(near.height < fan.height * 0.25);
  }
  at(4.2);
  assert.equal(rim.y, -43);
  assert.equal(guest.rotation, -Math.PI);
  assert.equal(part('flushed').visible, false);
  scene.kick(4.2, 1);
  at(4.32);
  const plank = art.cutout('ringpull', 7);
  for (const bit of scene.view.getChildrenByLabel('pumped out', true))
    assert.ok('texture' in bit && bit.texture !== plank);
  assert.equal(part('flushed').visible, true);
  assert.equal(seal.x, latch);
});

function isMesh(
  node: Waterworks['view'],
): node is ReturnType<typeof paintGrid> {
  return 'geometry' in node;
}

void test('the friars can take the stage with only their costumes while the crowd rail is still loading', async (t) => {
  const art = theatre(t, 1368, 912);
  await art.load(costumePath('acid'));
  assert.equal(art.rail('gut').width, 1);
  assert.equal(waterReady(11, art), true);
});

void test('the friars tie one continuous loop between their hands and drag the knot toward either kick without hanging a second fence', async (t) => {
  const { scene, art, at, part } = await pool(t, 10);
  const rail = art.rail('gut');
  assert.equal(rail.width, 1024);
  const stage = part('split intestine');
  assert.equal(
    stage.children.some((c) => 'texture' in c && c.texture === rail),
    false,
  );
  const front = stage.getChildrenByLabel('gut-string').filter(isMesh)[1];
  if (!front) throw new Error('Missing gut loop');
  const xy = front.geometry.positions;
  const row = xy.length / 4;
  const knot = () => {
    const a = row - 2;
    const b = xy.length - 2;
    assert.deepEqual(xy.slice(a, a + 2), xy.slice(b, b + 2));
    assert.deepEqual(
      xy.slice(a + row, a + row + 2),
      xy.slice(b - row, b - row + 2),
    );
    return xy[a] ?? 0;
  };
  scene.wreck(1);
  at(1.8);
  assert.equal(knot(), 0);
  scene.kick(2, -1);
  at(2.093);
  assert.ok(knot() < -18);
  scene.kick(3, 1);
  scene.fitSky(-0.31, 0.95);
  at(3.093);
  assert.ok(knot() > 18);
});

void test('opposite kicks pull opposite ends of the gut and the friars hold the same rope through a resize without replacing its buffers', async (t) => {
  const { scene, at, part, art } = await pool(t, 10);
  const [left, right] = scene.view.getChildrenByLabel('zip pull', true);
  if (!left || !right) throw new Error('Missing zip pull');
  const strands = scene.view
    .getChildrenByLabel('gut-string', true)
    .filter(isMesh);
  assert.equal(strands.length, 2);
  const [back, front] = strands;
  if (!back || !front) throw new Error('Missing intestine');
  const xy = front.geometry.positions;
  at(0);
  assert.equal(front.visible, false);
  scene.wreck(1);
  at(2);
  assert.equal(front.visible, true);
  assert.equal(part('prayer').visible, false);
  assert.equal(part('gut flora').visible, false);
  const caught = right.x;
  scene.kick(2, -1);
  at(2.132);
  assert.ok(-left.x > right.x + 18);
  assert.ok(right.x > caught + 21);
  at(2.4);
  assert.equal(part('gut flora').visible, true);
  at(2.132);
  const tug = xy.slice();
  scene.kick(3, 1);
  at(3.093);
  assert.ok(right.x > -left.x + 18);
  scene.fitSky(-0.33, 0.92);
  at(4.6);
  assert.notDeepEqual(tug, xy);
  scene.fitSky(0, 1);
  at(2.132);
  assert.equal(front.geometry.positions, xy);
  assert.deepEqual(xy, tug);
  assert.equal(back.batched, true);
  const sheet = art.get(PAGE);
  const buffers = front.geometry.buffers.slice();
  scene.view.destroy({ children: true, context: true });
  assert.equal(sheet.destroyed, false);
  assert.deepEqual(
    buffers.map((v) => v.destroyed),
    [true, true, true],
  );
});

void test('a blow on the posed king spits a seal and the fatal belly flop cracks his own bowl before the second bounce blows out the whole stand', async (t) => {
  const { scene, art, at } = await pool(t, 6);
  const { host, s } = bossBout(6);
  const king = new Headliner(
    'lobster',
    art.headliner('lobster'),
    art.actor('stopper'),
    art,
  );
  t.after(() => king.dispose());
  king.update(s, host, s.time + 0.34);
  const boss = king.view;
  scene.rival(host, boss);
  at(1);
  const seal = node(boss, 'sea lion');
  const fracture = node(boss, 'hairline fracture');
  const reef = node(boss, 'empty the reef');
  assert.equal(seal.visible, false);
  host.hp--;
  scene.rival(host, boss);
  at(1.18);
  assert.ok(seal.visible && seal.y < -100);
  const buoy = art.cutout('ringpull', 0);
  const ring = node(boss, 'returned ring');
  assert.ok(ring.visible && 'texture' in ring && ring.texture === buoy);
  scene.rival(host, boss);
  at(1.56);
  assert.equal(seal.visible, false);
  assert.equal(scene.finish('jaws', boss), undefined);
  assert.equal(scene.finish('lobster', boss), 1.21);
  const finish = (dt: number) => {
    king.finish(s.time + 0.34 + dt);
    at(1.56 + dt);
  };
  finish(0.28);
  assert.equal(node(boss, 'curled tail').visible, true);
  assert.equal(fracture.visible, false);
  finish(0.36);
  const seat = node(boss, 'porcelain');
  const cape = seat.toLocal({ x: 0, y: 0 }, node(boss, 'ermine'));
  assert.ok(Math.abs(cape.x + 6) < 0.01 && cape.y > -46);
  assert.equal(fracture.visible, true);
  assert.equal(reef.visible, false);
  finish(0.79);
  assert.equal(reef.visible, true);
  assert.ok(node(boss, 'evacuated seal').y < -97);
  const float = node(boss, 'flushed ring');
  assert.ok(float.visible && 'texture' in float && float.texture === buoy);
  assert.ok(node(boss, 'royal geyser').scale.y > 1.6);
  const spout = node(boss, 'evacuated seal');
  const held = [spout.x, spout.y, spout.rotation];
  finish(0.79);
  assert.deepEqual([spout.x, spout.y, spout.rotation], held);
  assert.equal(boss.getChildrenByLabel('hairline fracture', true).length, 1);
  finish(1.205);
  assert.equal(node(boss, 'curled tail').visible, false);
});

void test('a partially decoded reef keeps the current moving and withholds the stand until its borrowed actors arrive', async (t) => {
  const art = theatre(t, 1368, 912);
  const plate = venuePainting(venueAt(ROUTE, 6));
  await Promise.all([art.load(plate), art.load(PAGE), art.prepareCommon()]);
  assert.equal(waterReady(7, art), false);
  const scene = new Waterworks('reef', art.get(plate), undefined, art);
  t.after(() => scene.view.destroy({ children: true, context: true }));
  scene.frame(1, 1, 0.72, 0);
  assert.equal(node(scene.view, 'swell').visible, true);
  assert.equal(scene.view.getChildByLabel('underwater grandstand', true), null);
  await art.prepareStop(ROUTE, 6);
  assert.equal(waterReady(7, art), true);
  assert.equal(art.get(PAGE).source.autoGenerateMipmaps, true);
});

const SHAPES = [
  [320, 568],
  [390, 844],
  [844, 390],
  [1280, 720],
  [2280, 720],
] as const;

void test('all three wrecks stay above the fighting lane on portrait, landscape and desktop after a boss wound', async (t) => {
  const art = theatre(t, 1368, 912);
  await art.prepareCommon();
  for (const [stop, subject] of [
    [5, 'shared swim ring'],
    [6, 'underwater grandstand'],
    [10, 'split intestine'],
  ] as const) {
    await art.prepareStop(ROUTE, stop);
    const place = venueAt(ROUTE, stop);
    const screen = await mountPainting(art, place);
    t.after(() => screen.view.destroy({ children: true, context: true }));
    const show = node(screen.view, subject);
    const { s, host } = bossBout(stop);
    host.hp--;
    screen.react(s);
    for (let i = 0; i < 151; i++) {
      const time = i / 24;
      if (i % 8 === 1) screen.kick(i % 16 === 1 ? 1 : -1);
      for (const [width, height] of SHAPES) {
        const { ground, lane } = fitLayout({
          width,
          height,
          dpr: 1,
          safe: { top: 0, bottom: 0, left: 0, right: 0 },
        });
        screen.fit(width, ground, lane);
        screen.place(0, time, i % 2 === 1 ? 3 : 0);
        const { minX, maxX, minY, maxY } = show.getBounds();
        const why = [width, height, time, minX, maxX, minY, maxY].join(' ');
        assert.ok(minX > 0 && maxX < width, why);
        assert.ok(minY > 0 && maxY < lane, why);
      }
    }
  }
});
