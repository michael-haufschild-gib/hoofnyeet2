import assert from 'node:assert/strict';
import test, { type TestContext } from 'node:test';
import { STEP } from '../../src/sim/tuning';
import { commandShow } from '../../src/sim/types/command';
import { ServiceShow } from '../../src/view/footwork/service/show';
import { FOOTWORK_PICTURES } from '../../src/view/footwork/pictures';
import { theatre } from '../support/theatre';
import { shaderCanvas } from '../support/shader-canvas';

async function chapel(t: TestContext) {
  shaderCanvas(t);
  const art = theatre(t, 896, 672);
  await Promise.all(FOOTWORK_PICTURES.map((path) => art.load(path)));
  const show = new ServiceShow(art);
  t.after(() => show.view.destroy({ children: true, context: true }));
  const floor = 344;
  const grid = { ground: floor, zoom: 1 };
  const draw = (tick: number) => show.draw(tick * STEP, 600, 475, grid);
  const prop = (label: string) => {
    const node = show.view.getChildByLabel(label, true);
    if (!node) assert.fail('No ' + label);
    return node;
  };
  const sheep = art.actor('sheep');
  return { show, draw, prop, sheep, floor };
}

function near(actual: number, wanted: number) {
  assert.ok(Math.abs(actual - wanted) < 0.05, actual + ' misses ' + wanted);
}

const points = [
  ['LRLRL.LL', ['flying heart 0', 'flying heart 1', 'flying heart 2'], 0, 0],
  [
    'LRLRL.RR',
    ['upper plate soprano', 'upper plate bass', 'upper plate'],
    -70,
    -37,
  ],
  ['LRLRL.LLR', ['holy water 1'], 144, -65],
  ['LRLRL.LRL', ['flaming crank'], 82, 72],
  ['LRLRL.RX', ['cloth hook 1'], 0, 0],
] as const;

void test('all sixteen service strikes track a lead on phone, correct to the real hit and keep contact through a desktop turn', async (t) => {
  const { show, prop, sheep } = await chapel(t);
  const ground = 457;
  const zoom = 0.54;
  let count = 0;
  for (const [code, tools, px, py] of points) {
    for (const side of [-1, 1] as const) {
      show.start(code, side);
      for (const [strike, beat] of commandShow(code).strikes.entries()) {
        const x = (beat.side || -1) * -side * (137 + strike * 21);
        const y = -63 - strike * 11;
        const lead = { strike, x: x * 0.95, y: y + 12, h: 88 };
        show.draw((beat.tick - 1) * STEP, 320, 597, { ground, zoom, lead });
        const tip = prop(tools[strike] ?? tools[0]);
        assert.equal(tip.visible, true);
        const point = { x: px, y: py };
        const before = tip.toGlobal(point);
        const gap = Math.hypot(
          before.x - 160 - lead.x * zoom,
          before.y - ground - lead.y * zoom,
        );
        assert.ok(gap < 24 * zoom, tip.label + ' missed wind-up by ' + gap);
        show.hit(160 + x * zoom, ground + y * zoom, 88 * zoom, sheep, strike);
        show.draw(beat.tick * STEP, 320, 597, { ground, zoom });
        near(tip.toGlobal(point).x, 160 + x * zoom);
        near(tip.toGlobal(point).y, ground + y * zoom);
        show.draw((beat.tick + 0.8) * STEP, 1440, 720, {
          ground: 534,
          zoom: 1.51,
        });
        const landed = tip.toGlobal(point);
        const offset = Math.hypot(
          landed.x - 720 - x * 1.51,
          landed.y - 534 - y * 1.51,
        );
        assert.ok(
          offset < 3,
          tip.label + ' slipped ' + offset + 'px during the impact tick',
        );
        count++;
      }
    }
  }
  assert.equal(count, 32);
});

void test('four hearts strike their own donors and lift them off a raised floor while the organ stays planted', async (t) => {
  const { show, draw, prop, sheep, floor } = await chapel(t);
  const shots = [
    [39, 0, -131, 272],
    [103, 1, 165, 248],
    [180, 2, -116, 294],
    [180, 2, -226, 236],
  ] as const;
  for (const side of [-1, 1] as const) {
    show.start('LRLRL.LL', side);
    for (const [, strike, x, y] of shots)
      assert.equal(show.hit(300 - x * side, y, 94, sheep, strike), true);
    for (const [i, [tick, , x, y]] of shots.entries()) {
      draw(tick);
      const heart = prop('flying heart ' + i);
      const guest = prop('pew ' + (i + 1));
      const organ = prop('pipe organ');
      near(organ.toGlobal({ x: 0, y: 136 }).y, floor);
      near(heart.getGlobalPosition().x, 300 - side * x);
      near(heart.getGlobalPosition().y, y);
      near(guest.getGlobalPosition().y, y);
      const height = heart.scale.y;
      draw(tick + 4);
      assert.ok(heart.scale.y < height * 0.85);
      draw(tick + 38);
      assert.ok(guest.getGlobalPosition().y < y - 46);
      assert.ok(Math.abs(guest.x - heart.x) < 5);
    }
  }
});

void test('each pair of dentures clamps a scored opponent between its incisors before tossing it clear', async (t) => {
  const { show, draw, prop, sheep } = await chapel(t);
  const bites = [
    [190, 2, 147, 268, ''],
    [29, 0, 139, 280, ' soprano'],
    [75, 1, -205, 204, ' bass'],
    [190, 2, 236, 258, ' alto'],
  ] as const;
  for (const side of [-1, 1] as const) {
    show.start('LRLRL.RR', side);
    for (const [, strike, x, y] of bites)
      show.hit(300 - x * side, y, 89, sheep, strike);
    for (const [tick, , x, y, name] of bites) {
      draw(tick);
      const upper = prop('upper plate' + name);
      const lower = prop('lower plate' + name);
      const front = upper.toGlobal({ x: -70, y: -37 });
      const back = lower.toGlobal({ x: -70, y: 43 });
      near(front.x, 300 - side * x);
      near(front.y, y);
      near(back.x, front.x);
      near(back.y, front.y);
      draw(tick + 15);
      assert.ok(upper.getGlobalPosition().y < y - 45);
    }
  }
});

void test('false teeth stay off the pony in rehearsal and shed no blood on empty lanes or surviving opponents', async (t) => {
  const { show, draw, prop, floor } = await chapel(t);
  show.start('LRLRL.RR', -1, true);
  for (let tick = 0; tick < 260; tick++) {
    draw(tick);
    for (const part of show.view.children[0]?.children ?? []) {
      if (!part.visible || !part.label.includes('plate')) continue;
      for (const x of [-128, -64, 0, 115]) {
        const edge = part.toGlobal({
          x,
          y: part.label.startsWith('upper') ? -58 : 60,
        });
        assert.ok(
          edge.y < floor - 154 || Math.abs(edge.x - 300) >= 75,
          part.label + ' at ' + tick,
        );
      }
    }
  }
  for (const struck of [false, true]) {
    show.start('LRLRL.RR', 1);
    if (struck) show.hit(122, 285, 86, undefined, 2);
    draw(195);
    assert.equal(prop('red wake').visible, false);
    assert.equal(prop('pew 3').visible, false);
  }
});

void test('the font lashes each lane with water, pulls its catch inside and spits everyone up after the brick lands', async (t) => {
  const { show, draw, prop, sheep, floor } = await chapel(t);
  const hits = [
    [47, 0, 1, 197, 293],
    [47, 0, 2, 95, 202],
    [120, 1, 1, 501, 269],
    [184, 2, 1, 438, 295],
    [184, 2, 2, 531, 280],
  ] as const;
  show.start('LRLRL.LLR', -1);
  for (const [, strike, , x, y] of hits) show.hit(x, y, 94, sheep, strike);
  for (const [i, [tick, , hand, x, y]] of hits.entries()) {
    draw(tick);
    const font = prop('baptismal font');
    near(font.toGlobal({ x: 0, y: 124 }).y, floor);
    const jet = prop('holy water ' + hand);
    const guest = prop('pew ' + (i + 1));
    const tip = { x: 144, y: -65 };
    near(jet.toGlobal(tip).x, x);
    near(jet.toGlobal(tip).y, y);
    draw(tick + 9);
    near(jet.toGlobal(tip).x, guest.getGlobalPosition().x);
    near(jet.toGlobal(tip).y, guest.getGlobalPosition().y);
    assert.ok(guest.getGlobalPosition().y < y - 24);
    if (tick < 184) {
      draw(tick + 24);
      assert.equal(guest.visible, false);
    }
  }
  draw(184);
  const brick = prop('brick');
  near(brick.getGlobalPosition().x, 438);
  near(brick.getGlobalPosition().y, 295);
  const size = brick.scale.y;
  draw(188);
  assert.ok(brick.scale.y < size * 0.85);
  draw(228);
  for (let i = 1; i <= 5; i++) {
    const guest = prop('pew ' + i);
    assert.equal(guest.visible, true);
    assert.ok(guest.getGlobalPosition().y < floor - 185);
  }
});

void test('the burning pedal grabs five moving targets, spins each one and snaps its belt on the fifth', async (t) => {
  const { show, draw, prop, sheep, floor } = await chapel(t);
  const kicks = [
    [32, -112, 289],
    [66, 167, 212],
    [102, -192, 271],
    [143, 223, 234],
    [198, -203, 241],
  ] as const;
  const pedal = { x: 82, y: 72 };
  for (const side of [-1, 1] as const) {
    show.start('LRLRL.LRL', side);
    for (const [i, [tick, x, y]] of kicks.entries()) {
      show.hit(300 - side * x, y, 82, sheep, i);
      draw(tick);
      const crank = prop('flaming crank');
      const guest = prop('pew ' + (i + 1));
      near(crank.toGlobal(pedal).x, 300 - side * x);
      near(crank.toGlobal(pedal).y, y);
      near(prop('exorcise bike').toGlobal({ x: 0, y: 137 }).y, floor);
      draw(tick + 7);
      near(crank.toGlobal(pedal).x, guest.getGlobalPosition().x);
      near(crank.toGlobal(pedal).y, guest.getGlobalPosition().y);
      assert.equal(prop('bicycle chain 1').visible, true);
      draw(tick + 28);
      assert.ok(guest.getGlobalPosition().y < y - 80);
    }
    assert.equal(prop('bicycle chain 1').visible, false);
    assert.equal(prop('red wake').visible, true);
    show.start('LRLRL.LRL', side);
    draw(207);
    assert.equal(prop('red wake').visible, false);
  }
});

void test('a planted table hooks diners by the waist and its cloth leaves only the trousers it actually took', async (t) => {
  const { show, draw, prop, sheep, floor } = await chapel(t);
  const hits = [
    [82, 0, 416, 247, true],
    [82, 0, 527, 273, false],
    [211, 1, 71, 278, false],
    [211, 1, 498, 239, true],
    [211, 1, 182, 294, true],
  ] as const;
  show.start('LRLRL.RX', -1);
  for (const [, strike, x, y, taken] of hits)
    show.hit(x, y, 94, taken ? sheep : undefined, strike);
  for (const [i, [tick, strike, x, y, taken]] of hits.entries()) {
    draw(tick);
    near(prop('refectory table').toGlobal({ x: 0, y: 59 }).y, floor);
    const cloth = prop('cloth hook ' + (i + 1 - strike * 2));
    assert.equal(cloth.visible, true);
    near(cloth.getGlobalPosition().x, x);
    near(cloth.getGlobalPosition().y, y);
    const guest = prop('pew ' + (i + 1));
    draw(tick + 12);
    assert.equal(guest.visible, taken);
    if (taken) {
      assert.ok(guest.getGlobalPosition().y < y - 44);
      near(guest.getGlobalPosition().y, cloth.getGlobalPosition().y);
    }
    draw(256);
    assert.equal(prop('trousers ' + (i + 1)).visible, taken);
  }
  show.start('LRLRL.RX', 1);
  draw(256);
  for (let i = 1; i <= 5; i++)
    assert.equal(prop('trousers ' + i).visible, false);
});
