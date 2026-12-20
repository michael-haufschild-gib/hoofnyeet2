import assert from 'node:assert/strict';
import test, { type TestContext } from 'node:test';
import { STEP } from '../../src/sim/tuning';
import { commandShow } from '../../src/sim/types/command';
import type { FootCode } from '../../src/sim/types/footwork';
import { OfficeShow } from '../../src/view/footwork/office/show';
import { actorPath } from '../../src/view/players/program';
import { shaderCanvas } from '../support/shader-canvas';
import { theatre } from '../support/theatre';

const briefs: readonly FootCode[] = [
  'LLXLL.LL',
  'LLXLL.RR',
  'LLXLL.LLR',
  'LLXLL.LRL',
  'LLXLL.RX',
];

async function office(t: TestContext) {
  shaderCanvas(t);
  const art = theatre(t, 1152, 864);
  await Promise.all([
    art.load('/arcade/cast/stunt-office.webp'),
    art.load(actorPath('sheep')),
  ]);
  const show = new OfficeShow(art);
  t.after(() => show.view.destroy({ children: true, context: true }));
  return { show, art };
}

function prop(show: OfficeShow, name: string) {
  const part = show.view.getChildByLabel(name, true);
  if (!part) throw new Error('Missing office prop ' + name);
  return part;
}

function visible(show: OfficeShow, name: string, count: number) {
  return Array.from({ length: count }, (_, i) =>
    prop(show, name + ' ' + (i + 1)),
  ).filter((p) => p.visible);
}

void test('the office issues all twenty-eight rehearsal impacts from a retained set and the twelve full cells', async (t) => {
  const { show, art } = await office(t);
  const labels = [
    'robot',
    'pink 1',
    'blade',
    'receipt',
    'eye',
    'rack',
    'cloud',
    'mum',
    'sandal',
    'cow',
    'cursor',
    'correct',
  ];
  for (const [i, name] of labels.entries()) {
    const part = prop(show, name);
    if (!('texture' in part)) throw new Error('Missing cell');
    assert.equal(part.texture, art.stuntProp('LLXLL', i));
  }
  let total = 0;
  for (const code of briefs) {
    show.start(code, 1, true);
    const score = commandShow(code);
    for (const hit of score.strikes) {
      show.draw(hit.tick * STEP, 390, 544);
      const hits = visible(show, 'contact', 6).length;
      assert.equal(hits, hit.count);
      total += hits;
    }
    assert.equal(show.draw((score.ticks + 107) * STEP, 390, 544), false);
  }
  assert.equal(total, 28);
});

void test('the robot holds its telescoping saw and all five pink slips reach different seats', async (t) => {
  const { show } = await office(t);
  show.start('LLXLL.LL', -1, true);
  show.draw(35 * STEP, 568, 320);
  const blade = prop(show, 'blade');
  assert.ok(blade.x < 0);
  const angle = blade.rotation;
  assert.equal(prop(show, 'arm').visible, true);
  show.draw(90 * STEP, 568, 320);
  assert.notEqual(blade.rotation, angle);
  show.draw(227 * STEP, 568, 320);
  const letters = visible(show, 'pink', 5);
  assert.equal(letters.length, 5);
  assert.equal(new Set(letters.map((p) => p.x)).size, 5);
});

void test('receipt bands share one drawing and mummify the herd from the feet up before the giant eye breaks through', async (t) => {
  const { show } = await office(t);
  show.start('LLXLL.RR', -1, true);
  show.draw(54 * STEP, 320, 540);
  assert.ok(prop(show, 'receipt').getBounds().minX > 0);
  show.draw(104 * STEP, 320, 540);
  const bands = visible(show, 'band', 7);
  assert.ok(bands.length > 0 && bands.length < 7);
  assert.equal(prop(show, 'eye').visible, false);
  show.draw(235 * STEP, 320, 540);
  const pile = visible(show, 'band', 7);
  assert.equal(pile.length, 7);
  assert.equal(
    new Set(pile.map((p) => ('context' in p ? p.context : null))).size,
    1,
  );
  assert.ok(prop(show, 'eye').getBounds().width > 85);
  assert.equal(prop(show, 'receipt').visible, true);
});

void test('the rack lands on its own before the cloud comes down and crushes the servers flat', async (t) => {
  const { show } = await office(t);
  show.start('LLXLL.LLR', 1, true);
  show.draw(66 * STEP, 568, 320);
  const cloud = prop(show, 'cloud'),
    rack = prop(show, 'rack');
  const upright = rack.height;
  assert.equal(cloud.visible, false);
  show.draw(131 * STEP, 568, 320);
  assert.ok(cloud.visible && cloud.y < rack.y);
  const peak = cloud.y;
  show.draw(218 * STEP, 568, 320);
  assert.ok(cloud.y - peak > 60);
  assert.ok(rack.height < upright * 0.55);
});

void test('mum keeps her fingers at the heel through three blows on both sides', async (t) => {
  const { show } = await office(t);
  show.start('LLXLL.LRL', 1, true);
  for (const { tick } of commandShow('LLXLL.LRL').strikes) {
    show.draw(tick * STEP, 568, 320);
    const mum = prop(show, 'mum'),
      shoe = prop(show, 'sandal');
    const hand = mum.toGlobal({ x: 100, y: -26 }),
      heel = shoe.toGlobal({ x: 66, y: 58 });
    assert.ok(Math.abs(hand.x - heel.x) < 2 && Math.abs(hand.y - heel.y) < 2);
  }
});

void test('the pointer checks all nine panels before the steady confirmation sign comes down, then a restart clears every check', async (t) => {
  const { show } = await office(t);
  show.start('LLXLL.RX', -1, true);
  show.draw(103 * STEP, 390, 541);
  assert.equal(visible(show, 'check', 9).length, 1);
  show.draw(234 * STEP, 390, 541);
  assert.equal(visible(show, 'check', 9).length, 8);
  assert.equal(prop(show, 'correct').visible, false);
  show.draw(252 * STEP, 390, 541);
  assert.equal(visible(show, 'check', 9).length, 9);
  assert.equal(prop(show, 'correct').visible, true);
  assert.equal(prop(show, 'correct').alpha, 1);
  show.start('LLXLL.LL', -1);
  assert.equal(visible(show, 'check', 9).length, 0);
});

void test('the cloud and rack approach separately, keeping the cloud in frame until its dive on even a narrow phone', async (t) => {
  const { show } = await office(t);
  show.start('LLXLL.LLR', -1, true);
  show.draw(0, 320, 597);
  const rack = prop(show, 'rack'),
    cloud = prop(show, 'cloud');
  assert.ok(rack.getBounds().maxY <= 0);
  show.draw(141 * STEP, 320, 597);
  const bounds = cloud.getBounds();
  assert.ok(bounds.minX > 0 && bounds.maxX <= 320);
  assert.ok(cloud.x - rack.x > 205);
});
void test('mum changes hands behind the server without collapsing her silhouette', async (t) => {
  const { show } = await office(t);
  show.start('LLXLL.LRL', -1, true);
  for (const tick of [68, 70, 72, 155, 156, 157]) {
    show.draw(tick * STEP, 568, 320);
    assert.ok(prop(show, 'sandal').width > 128);
    assert.ok(prop(show, 'mum').width > 162);
  }
});

void test('all nine CAPTCHA marks stay in their own corners through the press and the spinning breakaway', async (t) => {
  const { show } = await office(t);
  for (const side of [-1, 1] as const) {
    show.start('LLXLL.RX', side);
    for (const tick of [236, 241, 271, 301, 315]) {
      show.draw(tick * STEP, 320, 398);
      const stamped = visible(show, 'check', 9);
      assert.equal(stamped.length, 9);
      for (const [i, stamp] of stamped.entries()) {
        const tile = prop(show, 'tile ' + (i + 1));
        const corner = tile.toLocal({ x: 0, y: 0 }, stamp);
        assert.ok(
          Math.hypot(corner.x + 30, corner.y + 29) < 0.001,
          stamp.label + ' at ' + tick,
        );
      }
    }
  }
});

void test('the CAPTCHA cursor punches the confirmation dome and springs clear as the tiles fly', async (t) => {
  const { show } = await office(t);
  for (const side of [-1, 1] as const) {
    show.start('LLXLL.RX', side);
    const hand = prop(show, 'cursor');
    const bell = prop(show, 'correct');
    const fingertip = () => hand.toGlobal({ x: -109, y: -111 });
    const base = () => bell.toGlobal({ x: 0, y: 144 }).y;
    show.draw(264 * STEP, 320, 398);
    const top = fingertip().y;
    const foot = base();
    for (const tick of [264, 268, 272]) {
      show.draw(tick * STEP, 320, 398);
      const crown = bell.toGlobal({ x: -80, y: -97 });
      const tip = fingertip();
      assert.ok(Math.hypot(crown.x - tip.x, crown.y - tip.y) < 1);
      assert.ok(Math.abs(base() - foot) < 0.01);
    }
    assert.ok(fingertip().y > top + 12);
    show.draw(279 * STEP, 320, 398);
    assert.ok(fingertip().y < top - 25);
    assert.ok(prop(show, 'tile 3').rotation > 0);
  }
});
