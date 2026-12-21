import assert from 'node:assert/strict';
import { test, type TestContext } from 'node:test';
import { STEP } from '../../src/sim/tuning';
import { commandShow } from '../../src/sim/types/command';
import type { FootCode } from '../../src/sim/types/footwork';
import { fitLayout } from '../../src/view/stage';
import { EndShow } from '../../src/view/footwork/end/show';
import { actorPath } from '../../src/view/players/program';
import type { paintGrid } from '../../src/view/scenery/paint-grid';
import { shaderCanvas } from '../support/shader-canvas';
import { isPaintedSprite, theatre } from '../support/theatre';

const STUNTS = [
  'LRXRR.LL',
  'LRXRR.RR',
  'LRXRR.LLR',
  'LRXRR.LRL',
  'LRXRR.RX',
] as const;

async function rig(t: TestContext) {
  shaderCanvas(t);
  const art = theatre(t, 1152, 864);
  await Promise.all(
    [
      '/arcade/cast/stunt-end.webp',
      '/arcade/cast/bunker.webp',
      actorPath('sheep'),
      '/art/carnage/brain.webp',
      '/art/carnage/heart.webp',
      '/art/carnage/tooth.webp',
      '/art/sprites/eye.webp',
      '/art/sprites/bone.webp',
    ].map((p) => art.load(p)),
  );
  const show = new EndShow(art);
  t.after(() => show.dispose());
  const draw = (age: number) => show.draw(age, 320, 341);
  const find = (label: string) => {
    const part = show.view.getChildByLabel(label, true);
    if (!part) throw new Error('Missing ' + label);
    return part;
  };
  const bodies = () =>
    show.view
      .getChildrenByLabel('launched guest', true)
      .filter((n) => n.visible);
  return { show, art, draw, find, bodies };
}

function when(code: FootCode, strike: number) {
  const hit = commandShow(code).strikes[strike];
  if (!hit) throw new Error('Missing strike');
  return hit.tick * STEP;
}

void test('all five end acts borrow a portrait at the exact contact on either opening, even after a late frame', async (t) => {
  const { art, show, draw, bodies } = await rig(t);
  for (const code of STUNTS)
    for (const side of [-1, 1] as const) {
      const score = commandShow(code);
      const offset = score.strikes.length - 1;
      const last = when(code, offset);
      show.start(code, side);
      show.hit(57, 228, 61, art.actor('sheep'), offset);
      draw(last - STEP);
      assert.equal(bodies().length, 0, code);
      draw(last);
      const [body] = bodies();
      if (!body) throw new Error(code);
      const at = body.toGlobal({ x: 0, y: 0 });
      assert.ok(Math.hypot(at.x - 57, at.y - 228) < 0.001, code);
      show.draw(last, 640, 682);
      const next = body.toGlobal({ x: 0, y: 0 });
      assert.ok(Math.hypot(next.x - 114, next.y - 456) < 0.001, code);
      draw(last + 0.15);
      const moved = body.toGlobal({ x: 0, y: 0 });
      assert.ok(Math.hypot(moved.x - 57, moved.y - 228) > 8, code);
      assert.equal(draw(last + 0.96), false, code);
    }
});

void test('five Practice stories use the real score, one empty live miss invents no sheep, and a replay keeps every transform stable', async (t) => {
  const { show, draw, bodies, find } = await rig(t);
  for (const code of STUNTS) {
    show.start(code, -1, true);
    const expected = commandShow(code).limit;
    const t0 = when(code, 0);
    draw(t0 - STEP);
    assert.equal(bodies().length, expected === 'all' ? 12 : expected, code);
    const remember = () =>
      bodies().map((n) => [
        n.x,
        n.y,
        n.scale.x,
        n.scale.y,
        n.rotation,
        n.alpha,
      ]);
    draw(t0 + 0.15);
    const first = remember();
    draw(t0 + 0.15);
    assert.deepEqual(remember(), first, code);
    show.start(code, 1);
    draw(t0 + 0.01);
    assert.equal(bodies().length, 0, code);
  }
  assert.equal(find('reset slider').visible, true);
});

void test('moons take turns hitting a jaw, the putter launches both eyes, and a second meteor splits off at the two-lane strike', async (t) => {
  const { show, draw, find } = await rig(t);
  show.start('LRXRR.LL', -1);
  const lanes = [-1, 1, -1];
  for (const [strike, side] of lanes.entries()) {
    draw(when('LRXRR.LL', strike));
    const skull = find('conker skull');
    assert.equal(Math.sign(skull.x), side);
    const moon = find(side === -1 ? 'west moon' : 'east moon');
    assert.ok(Math.abs(moon.x - skull.x) < 122);
  }
  show.start('LRXRR.RR', -1);
  for (const strike of [0, 1]) {
    draw(when('LRXRR.RR', strike));
    const ball = find(strike ? 'second putt' : 'first putt');
    assert.equal(ball.visible, true);
    assert.ok(ball.x > 0);
  }
  show.start('LRXRR.LLR', -1);
  const split = when('LRXRR.LLR', 2);
  draw(split - STEP);
  assert.equal(find('meteor twin').visible, false);
  draw(split + 0.13);
  assert.ok(find('meteor twin').x < 0 && find('angry meteor').x > 0);
});

void test('the egg separates at its own painted seam, then the jaws peck centre, left, right in score order', async (t) => {
  const { show, draw, find } = await rig(t);
  show.start('LRXRR.LRL', -1);
  draw(0.12);
  const lid = find('egg lid');
  const shell = find('egg cup');
  assert.equal(lid.y, shell.y);
  for (const [i, sign] of [0, -1, 1].entries()) {
    draw(when('LRXRR.LRL', i));
    assert.equal(Math.sign(find('upper beak').x), sign);
    assert.ok(lid.y < shell.y);
  }
});

void test('the reset pin stays in its slider, a whole wave converges on one closing seam and all borrowed art survives disposal', async (t) => {
  const { art, show, draw, find, bodies } = await rig(t);
  show.start('LRXRR.RX', 1, true);
  const wipe = when('LRXRR.RX', 0);
  const guest = art.actor('sheep');
  for (const age of [0.39, 1.2, wipe, wipe + 0.2]) {
    draw(age);
    const centre = find('reset slider').toGlobal({ x: 0, y: 155 });
    const grip = find('pinch glove').toGlobal({ x: 0, y: 0 });
    assert.ok(Math.hypot(grip.x - centre.x, grip.y - centre.y) < 0.001);
  }
  for (let i = 0; i < 80; i++)
    show.hit(30 + (i % 12) * 21, 241, 57, i % 2 ? undefined : guest, 0);
  draw(wipe);
  assert.equal(bodies().length, 16);
  const maxEdge = () => Math.max(...bodies().map((n) => Math.abs(n.x)));
  const west = maxEdge();
  draw(wipe + 0.255);
  assert.ok(maxEdge() < west * 0.7);
  const seam = show.view
    .getChildrenByLabel('inside reality', true)
    .find((n): n is ReturnType<typeof paintGrid> => 'geometry' in n);
  if (!seam) throw new Error('No zipper mesh');
  const buffer = seam.geometry.getBuffer('aPosition');
  const held = seam.geometry.positions.slice();
  draw(wipe + 0.255);
  assert.deepEqual(seam.geometry.positions, held);
  draw(wipe + 0.49);
  assert.notDeepEqual(seam.geometry.positions, held);
  assert.equal(bodies().length, 0);
  show.dispose();
  assert.equal(buffer.destroyed, true);
  assert.equal(guest.destroyed, false);
  assert.equal(art.stuntProp('LRXRR', 10).destroyed, false);
});

void test('stopping Factory Reset releases live portraits and reuses the hidden stage on the next opening', async (t) => {
  const { show, draw, bodies, find } = await rig(t);
  show.start('LRXRR.RX', -1, true);
  draw(0.55);
  const seam = find('inside reality');
  assert.equal(bodies().length, 12);
  show.stop();
  assert.equal(draw(1.1), false);
  assert.equal(bodies().length, 0);
  assert.equal(show.view.visible, false);
  show.start('LRXRR.RX', 1);
  assert.equal(draw(0.55), true);
  assert.equal(find('inside reality'), seam);
  assert.equal(bodies().length, 0);
});

void test('Factory Reset leaves a surviving boss at the strike while a real casualty winds into the seam', async (t) => {
  const { art, show, draw, bodies } = await rig(t);
  const hit = when('LRXRR.RX', 0);
  const portrait = art.common('sprites/eye');
  const face = (i: number) => {
    const part = bodies()[i];
    if (!isPaintedSprite(part)) assert.fail('Missing contact');
    return part;
  };
  for (const side of [-1, 1] as const) {
    show.start('LRXRR.RX', side);
    show.hit(112, 217, 131, undefined, 0);
    show.hit(261, 249, 47, portrait, 0);
    draw(hit - STEP);
    assert.equal(bodies().length, 0);
    draw(hit);
    const glint = face(0);
    assert.equal(glint.texture, art.cutout('bunker', 3));
    assert.equal(face(1).texture, portrait);
    const at = glint.getGlobalPosition();
    assert.ok(Math.hypot(at.x - 112, at.y - 217) < 0.001);
    draw(hit + 0.12);
    assert.deepEqual(glint.getGlobalPosition(), at);
    assert.ok(face(1).getGlobalPosition().x < 244);
    show.draw(hit + 0.12, 640, 682);
    const twice = glint.getGlobalPosition();
    assert.ok(Math.hypot(twice.x - 224, twice.y - 434) < 0.001);
    draw(hit + 0.22);
    assert.equal(glint.visible, false);
    assert.equal(face(0).texture, portrait);
    show.start('LRXRR.RX', side, true);
    draw(hit);
    assert.equal(face(0).texture, art.actor('sheep'));
  }
});

function openZipper(stage: Awaited<ReturnType<typeof rig>>, side: -1 | 1) {
  stage.show.start('LRXRR.RX', side);
  return { eye: stage.find('last witness'), pull: stage.find('reset slider') };
}

void test('Factory Reset holds its last eye in the tab below the board and looks after the departing glove on both sides', async (t) => {
  const stage = await rig(t);
  const { show } = stage;
  const wipe = when('LRXRR.RX', 0);
  for (const side of [-1, 1] as const) {
    const { eye, pull } = openZipper(stage, side);
    for (const [width, height] of [
      [320, 480],
      [320, 568],
      [390, 844],
      [568, 320],
    ] as const) {
      const { play, board, portrait, lane } = fitLayout({
        width,
        height,
        dpr: 2,
        safe: { left: 0, right: 0, top: 0, bottom: 0 },
      });
      show.draw(wipe, width, play);
      assert.ok(
        Math.abs(pull.toGlobal({ x: 0, y: 0 }).y - play * 0.711) < 0.001,
      );
      show.draw(wipe + 0.05, width, play);
      assert.equal(eye.visible, false);
      show.draw(wipe + 0.5, width, play);
      const caught = eye.rotation;
      for (const delay of [0.5, 0.6, 0.7]) {
        show.draw(wipe + delay, width, play);
        const pin = pull.toLocal({ x: 0, y: 0 }, eye);
        assert.ok(Math.hypot(pin.x, pin.y - 155) < 0.001);
        if (portrait) assert.ok(pull.getBounds().minY > board.bottom);
        assert.ok(eye.getBounds().height >= 26);
        assert.ok(eye.getBounds().maxY < lane);
      }
      assert.ok(caught > 1.3 && eye.rotation < 0);
    }
  }
});

void test('the escaping eye flies out of the knot into the moving pull tab before a second POWER can fire', async (t) => {
  const stage = await rig(t);
  const { draw } = stage;
  const wipe = when('LRXRR.RX', 0);
  for (const side of [-1, 1] as const) {
    const { eye, pull: slider } = openZipper(stage, side);
    draw(wipe + 13 * STEP);
    assert.equal(eye.visible, true);
    const aim = eye.getGlobalPosition();
    const start = slider.toGlobal({ x: 0, y: 155 });
    assert.ok(Math.abs(aim.x - start.x) > 20);
    assert.ok(aim.y < start.y - 18);
    let previous = start.y;
    for (const tick of [27, 34, 45, 52]) {
      draw(wipe + tick * STEP);
      const pin = slider.toGlobal({ x: 0, y: 155 });
      const held = eye.getGlobalPosition();
      assert.ok(held.y < previous);
      assert.ok(Math.hypot(held.x - pin.x, held.y - pin.y) < 0.001);
      assert.ok(eye.getBounds().height >= 26);
      previous = held.y;
    }
  }
});

void test('the full rip meets along every moving edge without painting four layers of fabric over the same phone pixels', async (t) => {
  const { show, draw } = await rig(t);
  show.start('LRXRR.RX', 1, true);
  const surface = (part: string) => {
    const stripe = show.view
      .getChildrenByLabel(part, true)
      .find((n): n is ReturnType<typeof paintGrid> => 'geometry' in n);
    if (!stripe) assert.fail('Missing ' + part);
    return stripe.geometry.positions;
  };
  const centre = surface('beyond the lining');
  const stripes = ['inside reality', 'torn welt', 'inner cuffs'].map(surface);
  const last = centre.length / 4 - 1;
  for (const age of [0.31, 1.1, 1.47, when('LRXRR.RX', 0), 2.48, 2.68]) {
    draw(age);
    for (let row = 0; row <= last; row++) {
      let l = centre[4 * row];
      let r = centre[4 * row + 2];
      for (let i = stripes.length - 1; i >= 0; i--) {
        const stripe = stripes[i];
        if (!stripe) assert.fail('Missing hem');
        const a = row * 4;
        const b = (2 * last - row) * 4;
        assert.equal(stripe[a + 2], l);
        assert.equal(stripe[b], r);
        assert.equal(stripe[a + 1], centre[a + 1]);
        assert.equal(stripe[b + 1], centre[a + 1]);
        l = stripe[a];
        r = stripe[b + 2];
      }
    }
  }
});

void test('a vertical pull still gives the gut string a round neck where it picks up the closest opponent', async (t) => {
  const { show, art, find } = await rig(t);
  show.start('LRXRR.RX', -1);
  show.hit(225, 358, 95, art.actor('sheep'), 0);
  show.draw(when('LRXRR.RX', 0), 540, 500, { ground: 405, zoom: 1 });
  const cord = show.view
    .getChildrenByLabel('elastic gut', true)
    .find((n): n is ReturnType<typeof paintGrid> => 'geometry' in n);
  if (!cord) assert.fail('Missing cord');
  const points = cord.geometry.positions;
  const [x = 0, y = 0, right = 0, bottom = 0] = points.slice(-4);
  const heart = find('racing heart');
  assert.ok(Math.abs(x - right) > 14);
  assert.ok(Math.abs(Math.hypot(x - right, y - bottom) - 28) < 0.01);
  assert.ok(Math.abs((x + right) * 0.5 - heart.x) < 0.01);
  assert.ok(Math.abs((y + bottom) * 0.5 - heart.y) < 0.01);
});
