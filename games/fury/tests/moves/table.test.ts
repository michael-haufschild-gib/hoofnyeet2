import assert from 'node:assert/strict';
import test, { type TestContext } from 'node:test';
import { STEP } from '../../src/sim/tuning';
import { commandShow, type CommandStrike } from '../../src/sim/types/command';
import type { FootCode } from '../../src/sim/types/footwork';
import { TableShow } from '../../src/view/footwork/table/show';
import { actorPath } from '../../src/view/players/program';
import { shaderCanvas } from '../support/shader-canvas';
import { theatre } from '../support/theatre';

const dinners: readonly FootCode[] = [
  'LRRL.LL',
  'LRRL.RR',
  'LRRL.LLR',
  'LRRL.LRL',
  'LRRL.RX',
];

async function fixture(t: TestContext) {
  shaderCanvas(t);
  const art = theatre(t, 1152, 864);
  await Promise.all([
    art.load('/arcade/cast/stunt-table.webp'),
    art.load('/art/carnage/tooth.webp'),
    art.load(actorPath('sheep')),
  ]);
  const show = new TableShow(art);
  t.after(() => show.view.destroy({ children: true, context: true }));
  return { show, art };
}

function find(show: TableShow, label: string) {
  const target = show.view.getChildByLabel(label, true);
  if (!target) throw new Error('Missing prop ' + label);
  return target;
}

function image(show: TableShow, label: string) {
  const target = find(show, label);
  if (!('texture' in target)) throw new Error('Missing cell ' + label);
  return target.texture;
}

function center(show: TableShow, label: string) {
  const target = find(show, label);
  const pos = target.getGlobalPosition();
  return [pos.x, pos.y].map(Math.round);
}

function active(show: TableShow, label: string) {
  return find(show, label).visible;
}

void test('all five suppers borrow the twelve full cells, keep separate punchlines and retire before the next command', async (t) => {
  const { art, show } = await fixture(t);
  const cells = [
    'mincer',
    'sausage',
    'skillet',
    'shell 1',
    'sunny left',
    'pot',
    'fork',
    'avocado',
    'pit',
    'dentist',
    'duck',
    'orange',
  ];
  for (const [slot, label] of cells.entries())
    assert.equal(image(show, label), art.stuntProp('LRRL', slot));
  const parts = [
    'heart',
    'sunny left',
    'cheese thread 1',
    'molar 1',
    'umbrella',
  ];
  for (const [index, code] of dinners.entries()) {
    const end = commandShow(code).ticks - 1;
    show.start(code, -1, true);
    assert.equal(show.draw((end + 37) * STEP, 568, 320), true);
    assert.deepEqual(
      parts.map((p) => active(show, p)),
      parts.map((_, i) => i === index),
    );
    assert.equal(show.draw((end + 108) * STEP, 568, 320), false);
    assert.equal(show.view.visible, false);
  }
});

function checkContact(show: TableShow, strike: CommandStrike, seat: number) {
  const contact = 'contact ' + seat;
  if (strike.tick > 0) {
    show.draw((strike.tick - 1) * STEP, 390, 588);
    assert.equal(active(show, contact), false);
  }
  show.draw(strike.tick * STEP, 390, 588);
  assert.equal(active(show, contact), true);
  const [x, y] = center(show, contact);
  assert.ok(x !== undefined && x > 0 && x < 390);
  assert.ok(y !== undefined && y > 0 && y < 588);
  if (strike.side !== 0) assert.equal(Math.sign(x - 195), -strike.side);
  show.draw((strike.tick + 30) * STEP, 390, 588);
  assert.equal(active(show, contact), false);
}

void test('the rehearsal flock meets every scored impact once, including the skillet on tick zero and all three squeezed by the duck', async (t) => {
  const { show } = await fixture(t);
  let count = 0;
  for (const code of dinners) {
    show.start(code, 1, true);
    let seat = 0;
    for (const strike of commandShow(code).strikes) {
      if (strike.count === 'all') throw new Error('Unbounded supper');
      for (let i = 0; i < strike.count; i++) {
        checkContact(show, strike, ++seat);
        count++;
      }
    }
  }
  assert.equal(count, 18);
});

void test('live contact starts on the projected actor, skips empty attacks and clears borrowed textures on interruption', async (t) => {
  const { show, art } = await fixture(t);
  const actor = art.common('carnage/tooth');
  show.start('LRRL.LL', 1);
  show.hit(83, 191, 61, actor, 1);
  show.draw(95 * STEP, 568, 320);
  assert.equal(active(show, 'diner 1'), false);
  assert.equal(active(show, 'diner 2'), true);
  assert.equal(image(show, 'diner 2'), actor);
  assert.deepEqual(center(show, 'contact 2'), [83, 191]);
  assert.deepEqual(center(show, 'diner 2'), [83, 191]);
  assert.equal(Math.round(find(show, 'diner 2').getBounds().height), 61);
  show.start('LRRL.RX', -1);
  show.hit(321, 127, 50, undefined, 0);
  show.draw(90 * STEP, 568, 320);
  assert.equal(active(show, 'diner 1'), false);
  assert.equal(active(show, 'diner 2'), false);
  assert.notEqual(image(show, 'diner 2'), actor);
  assert.equal(active(show, 'mincer'), false);
  assert.deepEqual(center(show, 'contact 1'), [321, 127]);
  assert.equal(actor.destroyed, false);
});

void test('both handed performers stay in the opening after rotation and do not create or destroy children during a take', async (t) => {
  const { show } = await fixture(t);
  const count = show.view.children.length;
  const mains = ['mincer', 'skillet', 'pot', 'avocado', 'duck'];
  for (const [index, code] of dinners.entries()) {
    const main = mains[index];
    if (!main) throw new Error('Missing prop');
    const time = (commandShow(code).ticks - 38) * STEP;
    for (const [width, height] of [
      [320, 480],
      [568, 320],
      [1280, 720],
    ] as const) {
      show.start(code, -1, true);
      show.draw(time, width, height);
      assert.equal(active(show, main), true);
      const [x, y] = center(show, main);
      if (x === undefined || y === undefined) throw new Error('Missing pose');
      assert.ok(x > 0 && x < width && y > 0 && y < height);
      const before = find(show, main);
      const extent = before.getBounds();
      assert.ok(
        Math.max(extent.width, extent.height) > Math.min(width, height) * 0.31,
      );
      show.start(code, 1, true);
      show.draw(time / 2, height, width);
      show.draw(time, width, height);
      assert.deepEqual(center(show, main), [width - x, y]);
      assert.equal(find(show, main), before);
      assert.equal(show.view.children.length, count);
    }
  }
});

void test('the last citrus crush can take three live actors on one strike and stop before the cup rises without leaving a texture owner', async (t) => {
  const { show, art } = await fixture(t);
  const cutout = art.common('carnage/tooth');
  show.start('LRRL.RX', -1);
  const seats = [109, 279, 319];
  for (const x of seats) show.hit(x, 346, 62, cutout, 1);
  show.hit(17, 0, 59, art.actor('sheep'), 1);
  show.draw(199 * STEP, 390, 510);
  assert.equal(active(show, 'diner 1'), false);
  for (const [i, x] of seats.entries()) {
    assert.deepEqual(center(show, 'diner ' + (i + 2)), [x, 346]);
    assert.equal(image(show, 'diner ' + (i + 2)), cutout);
  }
  show.stop();
  show.stop();
  assert.equal(show.draw(220 * STEP, 390, 510), false);
  for (const seat of [2, 3, 4])
    assert.notEqual(image(show, 'diner ' + seat), cutout);
  assert.equal(cutout.destroyed, false);
});

void test('a dropped frame keeps the fourth fondue thread attached and the juice straw reaches the bill without cropping the umbrella', async (t) => {
  const { show } = await fixture(t);
  for (const [width, height] of [
    [568, 320],
    [320, 570],
    [1920, 1080],
  ] as const) {
    show.start('LRRL.LLR', -1, true);
    show.draw(228 * STEP, width, height);
    for (const seat of [1, 2, 3, 4]) {
      const string = 'cheese thread ' + seat;
      assert.deepEqual(center(show, string), center(show, 'diner ' + seat));
      assert.ok(
        find(show, string).getBounds().height > Math.min(width, height) * 0.17,
      );
    }
    show.start('LRRL.RX', -1, true);
    show.draw(255 * STEP, width, height);
    const shade = find(show, 'umbrella').getBounds();
    assert.ok(
      shade.minX >= 0 &&
        shade.minY >= 0 &&
        shade.maxY < height &&
        shade.maxX < width,
    );
    const straw = find(show, 'straw').getBounds();
    const [beak] = center(show, 'duck');
    assert.ok(beak !== undefined && straw.maxX > beak - width * 0.09);
  }
});
