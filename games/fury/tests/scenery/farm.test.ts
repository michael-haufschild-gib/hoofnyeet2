import assert from 'node:assert/strict';
import test, { type TestContext } from 'node:test';
import { realmArt, standardRoute } from '../../src/sim/content/realms';
import { venueAt } from '../../src/sim/content/venues';
import { fitLayout } from '../../src/view/stage';
import { Painting } from '../../src/view/scenery/painting';
import { composePicture } from '../../src/view/scenery/composition';
import { isPaintedSprite, theatre } from '../support/theatre';

const SCREENS = [
  [320, 480],
  [320, 568],
  [390, 844],
  [430, 932],
  [768, 1024],
  [568, 320],
  [844, 390],
  [1280, 720],
  [1920, 1080],
] as const;

async function hillside(t: TestContext) {
  const art = theatre(t, 1368, 912);
  await art.prepareStop(standardRoute(), 0);
  const painting = new Painting(
    art.get(realmArt('farm')),
    art,
    venueAt(standardRoute(), 0),
    0,
  );
  t.after(() => painting.view.destroy({ children: true, context: true }));
  function part(name: string) {
    const prop = painting.view.getChildByLabel(name, true);
    if (!prop) throw new Error('Missing ' + name);
    return prop;
  }
  function frame(width: number, height: number) {
    const stage = fitLayout({
      width,
      height,
      safe: { top: 0, bottom: 0, left: 0, right: 0 },
      dpr: 2,
    });
    painting.fit(width, stage.ground, stage.lane);
    painting.place(0, 1, 0);
    return stage;
  }
  return { painting, part, frame };
}

void test('the mill door stays clear of the fatality sign through phone rotation and the sails stay above the fight', async (t) => {
  const { part, frame } = await hillside(t);
  const tower = part('mill');
  const vane = part('weathercock');
  for (const [w, h] of SCREENS) {
    const { lane, sky, board } = frame(w, h);
    const foot = tower.toGlobal({ x: -44, y: 105 });
    assert.ok(
      foot.x > board.left + 176 * sky.signScale,
      'left jamb hidden at ' + w + '×' + h,
    );
    assert.ok(tower.toGlobal({ x: 0, y: 119 }).y < lane);
    assert.ok(tower.toGlobal({ x: 0, y: -118 }).y > 0);
    const weathercock = vane.toGlobal({ x: 0, y: 0 });
    assert.ok(weathercock.y < lane);
  }
});

void test('all four sails share a spindle as the hen rides, tumbles and returns to the mill over three laps', async (t) => {
  const { painting, part, frame } = await hillside(t);
  frame(390, 844);
  const rotor = part('capstan');
  const hen = part('hen');
  const vane = part('weathercock').children[1];
  if (!vane) throw new Error('Missing arrow');
  const rooster = vane.children[1];
  if (!isPaintedSprite(rooster)) throw new Error('Missing weathercock');
  const claw = {
    x: 62 - 144 * rooster.anchor.x,
    y: 136 - 144 * rooster.anchor.y,
  };
  let facing = 1;
  let turns = 0;
  const position = rotor.toGlobal({ x: 0, y: 0 });
  const point = { x: 0, y: 0 };
  let left = 1;
  let right = -1;
  let last = 0;
  let high = 0;
  let low = 0;
  for (let tick = 0; tick < 3600; tick++) {
    painting.place(0, tick / 120, 0);
    if (tick > 0) {
      assert.ok(rotor.rotation > last);
      assert.ok(Math.hypot(hen.x - point.x, hen.y - point.y) < 4);
    }
    assert.ok(Math.abs(hen.scale.x) >= 0.13, 'hen turned edge-on at ' + tick);
    if (hen.scale.x * facing < 0) {
      turns++;
      facing = -facing;
    }
    if (tick % 30 === 0) {
      const perch = vane.toLocal(claw, rooster);
      assert.ok(
        perch.y >= -2 && perch.y < 1,
        'rooster lost the arrow at ' + tick,
      );
      assert.equal(rotor.children.length, 4);
      for (const [index, blade] of rotor.children.entries()) {
        assert.equal(blade.rotation, (index * Math.PI) / 2);
        assert.deepEqual(blade.toGlobal({ x: 0, y: 0 }), position);
      }
    }
    last = rotor.rotation;
    point.x = hen.x;
    point.y = hen.y;
    high = Math.min(high, hen.y);
    low = Math.max(low, hen.y);
    right = Math.max(right, vane.scale.x);
    left = Math.min(left, vane.scale.x);
  }
  assert.equal(turns, 6);
  assert.ok(last > Math.PI * 15);
  assert.ok(right - left > 1.8);
  assert.ok(high < -100 && low >= 94);
});

void test('the balloon passenger keeps a hoof in the basket while peeking over either side', async (t) => {
  const { frame, painting, part } = await hillside(t);
  frame(390, 844);
  const car = part('flying mutton').children[1];
  const pilot = car?.children[0];
  const basket = car?.children[1];
  if (!isPaintedSprite(pilot) || !isPaintedSprite(basket))
    throw new Error('missing balloon crew');
  const rim = 32 - 144 * basket.anchor.y;
  let left = false;
  let right = false;
  const hoof = (x: number) =>
    basket.toLocal(
      { x: x - 144 * pilot.anchor.x, y: 120 - 144 * pilot.anchor.y },
      pilot,
    ).y;
  for (let i = 0; i < 960; i += 3) {
    painting.place(0, i / 120, 0);
    const a = hoof(36);
    const b = hoof(109);
    assert.ok(Math.max(a, b) >= rim, 'both hooves lifted at ' + i);
    if (a < rim - 3) left = true;
    if (b < rim - 3) right = true;
  }
  assert.equal(left && right, true);
});

void test('a travelling horizon never takes the hot air balloon off stage in mid flight', async (t) => {
  const { painting, part, frame } = await hillside(t);
  frame(390, 844);
  const balloon = part('flying mutton');
  painting.place(-190, 7.995, 0);
  assert.equal(balloon.visible, true);
  assert.ok(balloon.x > 390 + 35);
  painting.place(-194, 8, 0);
  assert.equal(balloon.visible, false);
  painting.place(-390, 20.005, 1);
  assert.ok(balloon.x < -35);
});

void test('cloud banks drift at their own speeds and windmills meet their reflections at the same seam after a resize', async (t) => {
  const { painting, part, frame } = await hillside(t);
  const clouds = part('fair winds').children.slice(0, 5);
  const mills = painting.view.getChildrenByLabel('mill', true);
  assert.equal(mills.length, 2);
  const [first, second] = mills;
  if (!first || !second) throw new Error('Missing reflected mill');
  for (const [w, h] of SCREENS) {
    const { ground, lane } = frame(w, h);
    const { span } = composePicture('farm', w, ground, lane);
    const start = clouds.map((c) => c.x);
    painting.place(0, 1.125, 3);
    const steps = clouds.map((c, i) =>
      Math.round(((c.x - (start[i] ?? 0)) * 1000) / span),
    );
    assert.deepEqual(steps, [1, 1, 1, 2, 2]);
    painting.place(-span / 2, 4.75, 1);
    assert.equal(first.parent?.parent?.visible, true);
    assert.equal(second.parent?.parent?.visible, true);
    const sum =
      first.toGlobal({ x: 0, y: 0 }).x + second.toGlobal({ x: 0, y: 0 }).x;
    assert.ok(Math.abs(sum - w) < 0.001);
    const origin = part('capstan').rotation;
    painting.place(span * 1.5, 4.75, 3);
    assert.equal(part('capstan').rotation, origin);
    assert.deepEqual(
      first.toGlobal({ x: 0, y: 0 }).y,
      second.toGlobal({ x: 0, y: 0 }).y,
    );
  }
});
