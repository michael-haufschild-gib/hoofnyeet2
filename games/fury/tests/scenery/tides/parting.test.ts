import assert from 'node:assert/strict';
import { test, type TestContext } from 'node:test';
import { standardRoute } from '../../../src/sim/content/realms';
import { venueAt } from '../../../src/sim/content/venues';
import { tapFury } from '../../../src/sim/sim';
import { stageParts, venuePainting } from '../../../src/view/players/program';
import { fitLayout } from '../../../src/view/stage';
import type { paintGrid } from '../../../src/view/scenery/paint-grid';
import { mountPainting, hangPainting } from '../workshop';
import { bossBout } from '../../combat/late-cast';
import { stepOnce } from '../../support/fury-bot';
import { theatre } from '../../support/theatre';
import { assertEggPocket, eggFarewell } from './farewell';

const ROUTE = standardRoute();
const SCREENS = [
  [320, 480],
  [320, 568],
  [360, 640],
  [375, 667],
  [390, 844],
  [568, 320],
  [844, 390],
  [1280, 720],
  [2280, 720],
] as const;

async function wash(t: TestContext, venue = venueAt(ROUTE, 30), fade = 0.6) {
  const art = theatre(t, 1368, 912);
  const paper = venuePainting(venue);
  const parts = stageParts(venue.level);
  if (!parts) throw new Error('Missing stage parts');
  await art.load(paper);
  await art.load(parts);
  const picture = art.get(paper);
  const sheet = art.get(parts);
  const scene = await mountPainting(art, venue, fade, picture);
  const fit = hangPainting(t, scene);
  const grid = (label: string) => {
    const node = scene.view
      .getChildrenByLabel(label, true)
      .find((item): item is ReturnType<typeof paintGrid> => 'geometry' in item);
    if (!node) throw new Error('Missing ' + label);
    return node;
  };
  return { scene, fit, grid, sheet, picture, art };
}

void test('one split sea follows the Egg Wash painting on a short reordered route and the neighbouring visits keep their own water', async (t) => {
  const { scene } = await wash(t, venueAt(['reef'], 2));
  for (const scroll of [0, 788, 2140, -688]) {
    scene.place(scroll, 7.6, 2);
    assert.equal(scene.view.getChildrenByLabel('parted wash', true).length, 1);
    assert.equal(
      scene.view.getChildrenByLabel('starboard breaker', true).length,
      1,
    );
  }
  for (const stop of [6, 18, 29, 31]) {
    const other = await wash(t, venueAt(ROUTE, stop));
    other.scene.place(0, 7.6, 2);
    assert.equal(
      other.scene.view.getChildrenByLabel('parted wash', true).length,
      0,
    );
  }
});

void test('the tide holds through the dissolve, rises on an empty stage and leaves a wide dry channel above both phones and desktops', async (t) => {
  const { scene, grid, fit } = await wash(t);
  const port = grid('port breaker');
  const starboard = grid('starboard breaker');
  scene.place(0, 0, 0);
  const held = port.geometry.positions.slice();
  scene.place(0, 0.6, 0);
  assert.deepEqual(port.geometry.positions, held);
  for (const [width, height] of SCREENS) {
    const { lane } = fit(width, height);
    scene.place(0, 0.46, 0);
    assert.ok(port.getBounds().minY > lane * 0.8);
    for (const age of [4.41, 9.55, 15.73, 22.63, 31.27]) {
      scene.place(0, age, 3);
      assert.equal(port.parent?.visible, true);
      const left = port.getBounds();
      const right = starboard.getBounds();
      assert.ok(left.x < 0 && right.maxX > width);
      assert.ok(left.width > width * 0.26 && right.width > width * 0.26);
      assert.ok(right.minX - left.maxX > width * 0.31);
      for (const bank of [port, starboard]) {
        const wash = bank.parent?.getBounds();
        if (!wash) throw new Error('Missing rolling wash');
        assert.ok(wash.minY >= 0 && wash.maxY <= lane + 0.001);
      }
      for (const extent of [left, right]) {
        assert.ok(extent.minY > 0 && extent.minY < lane * 0.52);
        assert.ok(Math.abs(extent.maxY - lane) < 0.001);
      }
    }
  }
});

void test('a boss wound raises the wash early, then two landed legs throw independent waves on the same frame', async (t) => {
  const { scene, grid } = await wash(t, venueAt(ROUTE, 30), 0);
  const port = grid('port breaker');
  const starboard = grid('starboard breaker');
  const { s, host } = bossBout(30);
  scene.place(0, 0.14, 0);
  scene.react(s);
  const lowWater = port.getBounds().minY;
  host.hp--;
  scene.react(s);
  scene.place(0, 0.87, 0);
  assert.ok(port.getBounds().minY < lowWater - 95);
  const left = port.geometry.positions.slice();
  const right = starboard.geometry.positions.slice();
  scene.kick(-1);
  scene.place(0, 0.87, 0);
  assert.notDeepEqual(port.geometry.positions, left);
  assert.deepEqual(starboard.geometry.positions, right);
  scene.kick(1);
  scene.place(0, 0.87, 0);
  assert.notDeepEqual(starboard.geometry.positions, right);
});

void test('skip, pause and rotation conserve the moving crests and the lower waterline never animates through the lane', async (t) => {
  const { scene, fit, grid } = await wash(t);
  const current = grid('port breaker');
  const foot = grid('port shallows');
  scene.place(0, 7.27, 0);
  const before = current.geometry.positions.slice();
  const still = foot.geometry.positions.slice();
  scene.place(0, 9.22, 0);
  assert.notDeepEqual(current.geometry.positions, before);
  assert.deepEqual(foot.geometry.positions, still);
  scene.place(0, 7.27, 3);
  assert.deepEqual(current.geometry.positions, before);
  fit(844, 390);
  scene.place(0, 7.27, 3);
  assert.notDeepEqual(current.geometry.positions, before);
  fit(320, 568);
  scene.place(0, 7.27, 3);
  assert.deepEqual(current.geometry.positions, before);
  const geometry = current.geometry;
  let uploads = 0;
  geometry.getBuffer('aPosition').on('update', () => {
    uploads++;
  });
  scene.place(0, 7.27, 3);
  assert.equal(uploads, 0);
  scene.place(0, 7.28, 3);
  assert.equal(uploads, 1);
  scene.place(0, 7.27, 3);
  assert.equal(current.geometry, geometry);
  assert.deepEqual(current.geometry.positions, before);
});

void test('the goggled eggs take turns tumbling through the spray and flail independently of the fixed surf', async (t) => {
  const { scene, grid } = await wash(t, venueAt(ROUTE, 30), 0);
  const [left, right] = scene.view.getChildrenByLabel('diving egg', true);
  if (!left || !right) throw new Error('Missing diving eggs');
  const shore = grid('still surf').geometry.positions.slice();
  scene.place(0, 4.49, 3);
  assert.ok(Math.cos(left.rotation) < -0.98);
  assert.ok(left.getBounds().minX > 0);
  assert.ok(right.getBounds().minX > 320);
  const glove = left.getChildrenByLabel('hand')[0];
  if (!glove) throw new Error('Missing glove');
  const raised = glove.rotation;
  scene.place(0, 4.64, 3);
  assert.ok(Math.abs(raised - glove.rotation) > 0.17);
  scene.place(0, 8.22, 3);
  assert.ok(Math.cos(right.rotation) < -0.98);
  assert.ok(right.getBounds().maxX < 320);
  assert.ok(left.getBounds().maxX < 0);
  assert.deepEqual(grid('still surf').geometry.positions, shore);
});

void test('a wide perch puts each upside-down rider beyond the outer third while the washer retains the middle fifth', async (t) => {
  const { scene, fit } = await wash(t, venueAt(ROUTE, 30), 0);
  const [left, right] = scene.view.getChildrenByLabel('diving egg', true);
  if (!left || !right) throw new Error('Missing diving eggs');
  const width = 1280;
  fit(width, 720);
  scene.place(0, 4.49, 3);
  const near = left.getBounds();
  const l = (near.minX + near.maxX) / (2 * width);
  assert.ok(l > 1 / 3 && l < 0.4);
  scene.place(0, 8.22, 3);
  const far = right.getBounds();
  const r = (far.minX + far.maxX) / (2 * width);
  assert.ok(r > 0.6 && r < 2 / 3);
});

void test('travel releases the paired wave buffers with the painting and keeps both borrowed pictures alive', async (t) => {
  const { scene, grid, sheet, picture } = await wash(t);
  scene.place(0, 8.12, 0);
  const crest = grid('starboard breaker');
  const buffer = crest.geometry.getBuffer('aPosition');
  assert.equal(sheet.listenerCount('update'), 2);
  scene.view.destroy({ children: true, context: true });
  assert.equal(buffer.destroyed, true);
  assert.equal(sheet.listenerCount('update'), 0);
  assert.equal(sheet.destroyed, false);
  assert.equal(picture.destroyed, false);
});

void test('after the knockout paper leaves the wash the two eggs slap palms, then the sea retreats for the trip', async (t) => {
  const { scene, fit, grid } = await wash(t, venueAt(ROUTE, 30), 0);
  const { lane } = fit(320, 568);
  const { s } = bossBout(30);
  const left = grid('port breaker'),
    right = grid('starboard breaker');
  const [port, starboard] = scene.view.getChildrenByLabel('diving egg', true);
  if (!port || !starboard) throw new Error('Missing diving eggs');
  s.phase = 'clear';
  s.since = s.time;
  const at = (age: number) => {
    s.time = s.since + age;
    scene.react(s);
    scene.place(0, 32 + age, 3);
    return right.getBounds().minX - left.getBounds().maxX;
  };
  assert.ok(at(1.22) > 95);
  assert.ok(at(2.01) <= 0);
  assert.ok(Math.abs(port.y - starboard.y) < 2);
  assert.ok(Math.abs(port.rotation - Math.PI * 2) < 0.4);
  const one = port.getChildrenByLabel('hand')[1]?.getBounds();
  const two = starboard.getChildrenByLabel('hand')[1]?.getBounds();
  if (!one || !two) throw new Error('Missing palms');
  assert.ok(one.maxX > 160 && two.minX < 160);
  const joined = left.geometry.positions.slice();
  at(2.01);
  assert.deepEqual(left.geometry.positions, joined);
  assert.ok(at(3.38) > 173);
  assert.ok(left.getBounds().minY > lane * 0.8);
  s.phase = 'travel';
  at(4.67);
  assert.ok(left.getBounds().minY > lane * 0.8);
});

void test('a left victory kick turns the pony without dragging the joined palms across the phone', async (t) => {
  const { scene, fit } = await wash(t);
  const layout = fit(320, 568);
  const { s } = bossBout(30);
  const egg = scene.view.getChildByLabel('diving egg', true);
  const palm = egg?.getChildrenByLabel('hand')[1];
  if (!palm) assert.fail('Missing palm');
  s.phase = 'clear';
  s.rank = 'C';
  s.since = s.time;
  s.pony.aim = 1;
  s.enemies.length = 0;
  s.step += 240;
  s.time += 2;
  scene.react(s, layout);
  scene.place(0, s.time, 3);
  const left = palm.getBounds().minX;
  tapFury(s, -1);
  stepOnce(s);
  assert.equal(s.pony.aim, -1);
  scene.react(s, layout);
  scene.place(0, s.time, 3);
  assert.ok(Math.abs(palm.getBounds().minX - left) < 1);
});

for (const [grade, delay, aim] of [
  ['C', 0, 1],
  ['A', 0, -1],
  ['S', 90, 1],
  ['S', 90, -1],
] as const)
  void test(`the Egg Wash pair meet below rank ${grade} clear of the boards and pony facing ${-aim} then spring apart before travel`, async (t) => {
    const { scene, art } = await wash(t, venueAt(ROUTE, 30), 0);
    const actors = await eggFarewell(t, art, aim);
    const { s, pose } = actors;
    s.rank = grade;
    const eggs = scene.view.getChildrenByLabel('diving egg', true);
    assert.equal(eggs.length, 2);
    const palms = eggs.map((egg) => egg.getChildrenByLabel('hand')[1]);
    const faces = eggs.map((egg) => egg.getChildByLabel('dive goggles'));
    for (const [width, height] of SCREENS) {
      const layout = fitLayout(
        {
          width,
          height,
          dpr: 2,
          safe: { left: 0, right: 0, top: 0, bottom: 0 },
        },
        width >= 1200 ? 'desktop' : 'mobile',
      );
      scene.fit(width, layout.ground, layout.lane);
      const { lane } = layout;
      for (let at = 0; at < 231 + delay; at++) pose(at, layout);
      for (let tick = 231; tick <= 273; tick++) {
        const at = tick + delay;
        const where = width + '×' + height + ' at ' + at;
        pose(at, layout);
        scene.react(s, layout);
        scene.place(0, 32 + at / 120, 3);
        for (const part of [...palms, ...faces]) {
          if (!part) throw new Error('Missing hand or face at ' + where);
          assertEggPocket(actors, layout, part.getBounds(), where);
        }
        const [a, b] = palms.map((p) => p?.getBounds());
        if (!a || !b) throw new Error('Missing palms at ' + where);
        if (tick <= 258) {
          assert.ok(
            Math.min(a.maxX, b.maxX) - Math.max(a.minX, b.minX) >= 8,
            where,
          );
          assert.ok(
            Math.min(a.maxY, b.maxY) - Math.max(a.minY, b.minY) >= 15,
            where,
          );
        }
        if (tick === 273) assert.ok(b.minX - a.maxX > 7, where);
      }
      s.time = s.since + 3.44;
      scene.react(s, layout);
      scene.place(0, 35.44, 3);
      for (const egg of eggs)
        assert.ok(
          egg.getBounds().minY > lane ||
            egg.getBounds().maxX < 0 ||
            egg.getBounds().minX > width,
        );
    }
  });
