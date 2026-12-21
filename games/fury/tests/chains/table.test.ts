import assert from 'node:assert/strict';
import test, { type TestContext } from 'node:test';
import { STEP } from '../../src/sim/tuning';
import { commandShow } from '../../src/sim/types/command';
import type { FootCode } from '../../src/sim/types/footwork';
import { TableShow } from '../../src/view/footwork/table/show';
import { fitLayout } from '../../src/view/stage';
import { knockoutScreen } from '../interval/knockout';
import { shaderCanvas } from '../support/shader-canvas';
import { theatre } from '../support/theatre';

async function dinner(t: TestContext) {
  shaderCanvas(t);
  const art = theatre(t, 896, 672);
  await Promise.all([
    art.load('/arcade/cast/stunt-table.webp'),
    art.load('/art/carnage/tooth.webp'),
    art.prepareActors(['sheep']),
  ]);
  const show = new TableShow(art);
  const paint = (tick: number) => show.draw(tick * STEP, 600, 475);
  t.after(() => show.view.destroy({ children: true, context: true }));
  const part = (name: string) => {
    const item = show.view.getChildByLabel(name, true);
    return item ?? assert.fail('Missing ' + name);
  };
  return { show, part, paint, body: art.actor('sheep') };
}

type Kitchen = Awaited<ReturnType<typeof dinner>>;
type Prop = ReturnType<Kitchen['part']>;
const cuts: readonly [FootCode, number, number, string][] = [
  ['LRRL.RR', 1, 186, 'skillet'],
  ['LRRL.RR', 0, -112, 'shell 1'],
  ['LRRL.LL', 0, -109, 'intake'],
  ['LRRL.LL', 1, 156, 'intake'],
  ['LRRL.LL', 2, -179, 'sausage'],
  ['LRRL.LLR', 0, -127, 'fork'],
  ['LRRL.LLR', 1, 161, 'fork'],
  ['LRRL.LLR', 2, 232, 'fork'],
  ['LRRL.LRL', 0, -130, 'molar 1'],
  ['LRRL.LRL', 1, -124, 'pit'],
  ['LRRL.LRL', 2, 167, 'pit'],
  ['LRRL.RX', 0, 191, 'orange'],
  ['LRRL.RX', 1, -142, 'ram 1'],
];

function close(actual: number, expected: number, label: string) {
  assert.ok(
    Math.abs(actual - expected) < 0.02,
    label + ' ' + actual + ' vs ' + expected,
  );
}

function touch(part: Prop, x: number, y: number) {
  assert.equal(part.visible, true, part.label);
  const point = part.toLocal({ x, y });
  const cell = part.height / Math.abs(part.scale.y);
  if (part.label === 'skillet') {
    const radius = Math.hypot(point.x / cell + 0.14, point.y / cell);
    close(radius, 0.335, 'cast iron radius');
  } else if (part.label === 'fork') {
    close(point.x / cell, 0, 'tines x');
    close(point.y / cell, 0.47, 'tines y');
  } else if (part.label === 'sausage') {
    close(point.x / cell, 0.42, 'tied end x');
    close(point.y / cell, -0.17, 'tied end y');
  } else if (part.label.startsWith('shell ')) {
    close(point.x / cell, 0, 'shell centre');
    close(Math.abs(point.y / cell), 0.18, 'shell lip');
  } else {
    close(point.x, 0, part.label + ' x');
    close(point.y, 0, part.label + ' y');
  }
}

void test('each farm prop touches the moving target at its strike on both phone layouts and desktop, including small and tall guests', async (t) => {
  const { show, part, body } = await dinner(t);
  let count = 0;
  for (const [w, h] of [
    [320, 480],
    [390, 844],
    [568, 320],
    [1280, 720],
  ] as const) {
    const grid = fitLayout(
      knockoutScreen(w, h),
      w === 1280 ? 'desktop' : 'mobile',
    );
    for (const [side, height] of [
      [-1, 56],
      [-1, 142],
      [1, 56],
      [1, 142],
    ] as const) {
      for (const [code, i, dx, name] of cuts) {
        const strike =
          commandShow(code).strikes[i] ?? assert.fail('Missing strike');
        const x = grid.cx - side * dx * grid.zoom;
        const y = grid.ground - (height * 0.5 + 7) * grid.zoom;
        show.start(code, side);
        if (strike.tick > 0)
          show.draw((strike.tick - 1) * STEP, w, grid.play, {
            ...grid,
            lead: {
              strike: i,
              x: -side * (dx + 2),
              y: -height * 0.5 - 7,
              h: height,
            },
          });
        assert.equal(show.hit(x, y, height * grid.zoom, body, i), true);
        show.draw(strike.tick * STEP, w, grid.play, grid);
        touch(part(name), x, y);
        const turned =
          w < h
            ? { width: 568, height: 320, zoom: 0.63, ground: 238 }
            : { width: 390, height: 590, zoom: 0.67, ground: 463 };
        show.draw(strike.tick * STEP, turned.width, turned.height, turned);
        touch(
          part(name),
          turned.width / 2 - side * dx * turned.zoom,
          turned.ground - (height * 0.5 + 7) * turned.zoom,
        );
        count++;
      }
    }
  }
  assert.equal(count, 208);
});

void test('a dry kitchen has no flying diners, stolen molars, false cheese threads, contact bursts or squeeze victims', async (t) => {
  const { show, part } = await dinner(t);
  for (const code of [
    'LRRL.LLR',
    'LRRL.LRL',
    'LRRL.LL',
    'LRRL.RR',
    'LRRL.RX',
  ] as const) {
    show.start(code, -1);
    for (const tick of [41, 97, 139, 193, 207, 225]) {
      show.draw(tick * STEP, 390, 588);
      for (const name of [
        'contact 1',
        'contact 2',
        'contact 3',
        'contact 4',
        'diner 1',
        'diner 2',
        'diner 3',
        'diner 4',
        'ram 1',
        'ram 2',
        'ram 3',
        'heart',
        'molar 1',
        'cheese thread 1',
        'cheese thread 4',
      ]) {
        assert.equal(
          part(name).visible,
          false,
          code + ' ' + name + ' at ' + tick,
        );
      }
    }
  }
});

void test('every rehearsal keeps the centre of the hoof lane clear through the last toss and the floor shadows on the boards', async (t) => {
  const { show } = await dinner(t);
  const stage = show.view.children[0] ?? assert.fail('Missing kitchen');
  const crossed = new Set<string>();
  for (const [w, h] of [
    [320, 480],
    [390, 844],
    [568, 320],
    [1280, 720],
  ] as const) {
    const floor = h * (w < h ? 0.83 : 0.76);
    for (const code of [
      'LRRL.LLR',
      'LRRL.LRL',
      'LRRL.LL',
      'LRRL.RR',
      'LRRL.RX',
    ] as const) {
      show.start(code, -1, true);
      const end = commandShow(code).ticks + 103;
      for (let tick = 0; tick < end; tick++) {
        show.draw(tick * STEP, w, h);
        const ground = (floor - stage.y) / stage.scale.y;
        for (const item of stage.children) {
          if (!item.visible) continue;
          if (item.label.startsWith('contact shadow'))
            close(item.y, ground, item.label);
          if (Math.abs(item.x) < 80 && item.y > ground - 167)
            crossed.add(code + ' ' + item.label);
        }
      }
    }
  }
  assert.deepEqual([...crossed], []);
});
const floor = 475 * 0.76;

function pressed(face: Prop, depth: number) {
  assert.equal(face.visible, true, face.label);
  assert.ok(face.height < 33, face.label + ' did not flatten');
  close(face.getGlobalPosition().y, floor - depth, face.label + ' on floor');
}

void test('the hopper draws both guests through its mouth and their sausage drives the third guest into the floor', async (t) => {
  const { show, part, paint, body } = await dinner(t);
  show.start('LRRL.LL', -1);
  show.hit(192, 276, 136, body, 0);
  show.hit(487, 312, 74, body, 1);
  show.hit(166, 262, 115, body, 2);
  paint(28);
  const first = part('diner 1');
  pressed(first, 15.5);
  paint(61);
  assert.equal(first.visible, false);
  paint(106);
  assert.equal(first.visible, true);
  assert.ok(first.getGlobalPosition().y < floor - 164);
  paint(132);
  assert.equal(part('diner 2').visible, false);
  paint(177);
  pressed(part('diner 3'), 17);
  paint(207);
  assert.equal(part('heart').visible, true);
  for (const name of ['diner 1', 'diner 2']) {
    const pt = part('sausage').toLocal(part(name).getGlobalPosition());
    close(Math.hypot(pt.x, pt.y), 288 * 0.116, 'face on skin');
  }
});

void test('the opening eggs trap two guests on one side and the swinging skillet stamps the third flat before lifting its chin', async (t) => {
  const { show, part, paint, body } = await dinner(t);
  show.start('LRRL.RR', -1);
  show.hit(193, 305, 92, body, 0);
  show.hit(130, 250, 155, body, 0);
  show.hit(405, 272, 143, body, 1);
  paint(0);
  touch(part('shell 3'), 130, 250);
  paint(96);
  assert.equal(part('shell 3').visible, false);
  const target = part('diner 3');
  paint(185);
  pressed(target, 11);
  const pan = part('skillet');
  const bowl = pan.toGlobal({ x: -288 * 0.14, y: 0 });
  close(bowl.y + pan.height * 0.335, floor - 11, 'iron on floor');
  paint(210);
  assert.ok(target.getGlobalPosition().y < floor - 108);
  assert.ok(target.height > 54);
});

void test('a second fork tine catches a taller neighbour, dips both, then leaves only the borrowed bodies dripping', async (t) => {
  const { show, part, paint, body } = await dinner(t);
  show.start('LRRL.LLR', -1);
  show.hit(185, 318, 68, body, 0);
  show.hit(59, 260, 148, body, 0);
  show.hit(415, 302, 85, undefined, 1);
  paint(55);
  const other = part('rod 1').toGlobal({ x: 0, y: 100 });
  close(other.x, 59, 'second skewer x');
  close(other.y, 260, 'second skewer y');
  paint(131);
  const pot = part('pot');
  close(pot.getGlobalPosition().y + pot.height * 0.346, floor, 'pot base');
  for (const seat of [1, 2]) {
    const face = part('diner ' + seat);
    assert.ok(face.height < 30);
    assert.ok(Math.abs(face.y - (pot.y - 22)) < 16);
  }
  paint(228);
  for (const seat of [1, 2, 3, 4])
    assert.equal(part('cheese thread ' + seat).visible, seat < 3);
});

void test('two molars pin their own guests, the avocado pit rebounds off a third and plugs the open mouth before blowing the teeth out', async (t) => {
  const { show, part, paint, body } = await dinner(t);
  show.start('LRRL.LRL', -1);
  show.hit(119, 279, 116, body, 0);
  show.hit(193, 290, 94, body, 0);
  show.hit(145, 306, 82, body, 1);
  show.hit(463, 301, 97, body, 2);
  paint(40);
  touch(part('molar 2'), 193, 290);
  paint(46);
  pressed(part('diner 1'), 15);
  pressed(part('diner 2'), 15);
  paint(131);
  pressed(part('diner 3'), 27);
  paint(151);
  assert.ok(part('diner 3').getGlobalPosition().y < floor - 186);
  paint(186);
  const jaw = part('dentist');
  touch(
    part('pit'),
    jaw.getGlobalPosition().x - 0.018 * jaw.width,
    jaw.getGlobalPosition().y + 0.127 * jaw.height,
  );
  assert.equal(part('molar 7').visible, false);
  paint(212);
  assert.equal(part('molar 7').visible, true);
  assert.ok(part('pit').x > jaw.x + 40);
});

void test('all three satellite pistons hit different heights together and pour the flattened guests into the glass', async (t) => {
  const { show, part, paint, body } = await dinner(t);
  show.start('LRRL.RX', -1);
  const guests = [
    [89, 238, 174],
    [201, 316, 61],
    [440, 297, 83],
  ] as const;
  for (const [x, y, h] of guests) show.hit(x, y, h, body, 1);
  paint(199);
  for (const [i, [x, y]] of guests.entries())
    touch(part('ram ' + (i + 1)), x, y);
  close(part('press').toGlobal({ x: 0, y: 67 }).y, floor, 'press base');
  const mast = part('rod 5');
  const base = part('press').toGlobal({ x: 71, y: -149 });
  close(mast.getGlobalPosition().x, base.x, 'mast socket x');
  close(mast.getGlobalPosition().y, base.y, 'mast socket y');
  const beam = part('rod 4').toGlobal({ x: 0, y: 100 });
  const top = mast.toGlobal({ x: 0, y: 100 });
  close(beam.x, top.x, 'joint x');
  close(beam.y, top.y, 'joint y');
  paint(206);
  for (const i of [0, 1, 2]) {
    const face = part('diner ' + (i + 2));
    pressed(face, 19);
    close(part('ram ' + (i + 1)).y, face.y, 'platen and pancake');
  }
  paint(253);
  for (const i of [0, 1, 2]) {
    const fruit = part('glass').toLocal(
      part('diner ' + (i + 2)).getGlobalPosition(),
    );
    assert.ok(Math.abs(fruit.x) <= 25 && fruit.y <= -36 && fruit.y >= -90);
  }
});
