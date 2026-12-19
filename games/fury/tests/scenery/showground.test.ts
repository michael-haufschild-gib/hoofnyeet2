import assert from 'node:assert/strict';
import test from 'node:test';
import { composePicture } from '../../src/view/scenery/composition';
import type { paintGrid } from '../../src/view/scenery/paint-grid';
import { chargedWave, marchingSheep, playButtons } from '../combat/entrants';
import { stepOnce } from '../support/fury-bot';
import { mountShowground, pieceOfShowground, closeToPin } from './box-seat';

void test('the first doughnut swallows four running legs and waits for a paid special before rolling up sweets', async (t) => {
  const { paper, view, frame } = await mountShowground(t, 1);
  const sausage = pieceOfShowground(view, 'runaway sausage');
  const head = pieceOfShowground(view, 'muffled bleat');
  const wheel = pieceOfShowground(view, 'rolling doughnut');
  frame(1.67);
  assert.equal(sausage.visible, true);
  assert.equal(sausage.getChildrenByLabel('runner').length, 4);
  frame(2.5);
  assert.equal(sausage.visible, false);
  const s = chargedWave();
  marchingSheep(s, 5, -1);
  playButtons(s, 'S');
  paper.react(s);
  paper.kick(-1);
  frame(3.2);
  assert.ok(head.scale.x > 0.2 && head.scale.x < 0.3);
  marchingSheep(s, s.time, 1);
  playButtons(s);
  paper.react(s);
  frame(4);
  assert.ok(head.scale.x > 0.4);
  const legs = wheel.getChildrenByLabel('jammed hoof');
  assert.equal(legs.length, 4);
  assert.ok((legs[0]?.rotation ?? 0) > 0.3 && (legs[3]?.rotation ?? 0) < -0.3);
  paper.kick(-1);
  frame(4.28);
  assert.ok(wheel.x < -60);
  const sweets = wheel.getChildrenByLabel('loose sweet');
  for (const sweet of sweets.slice(0, 2))
    closeToPin(Math.hypot(sweet.x, sweet.y), 68);
  paper.kick(1);
  paper.kick(1);
  frame(4.6);
  assert.ok(wheel.x > 60);
});

void test('the loaded ring follows both moving gums through a camera roll and the next bite ejects eleven teeth', async (t) => {
  const { paper, rig, view, world, fit, rival, frame } = await mountShowground(
    t,
    1,
  );
  const wheel = pieceOfShowground(view, 'rolling doughnut');
  rig.wreck(0);
  frame(4);
  const { s, host, body, draw } = rival();
  fit(844, 390);
  world.rotation = 0.015;
  world.x += 19;
  frame(4.53, 9);
  assert.equal(wheel.parent, rig.flight);
  closeToPin(Math.sin(wheel.rotation), 0);
  const upper = pieceOfShowground(body, 'upper').toGlobal({ x: -101, y: 10 });
  const lower = pieceOfShowground(body, 'lower').toGlobal({ x: -101, y: -9 });
  const ring = wheel.toGlobal({ x: 0, y: 0 });
  closeToPin(ring.x, 0.5 * (upper.x + lower.x));
  closeToPin(ring.y, 0.5 * (upper.y + lower.y));
  for (let i = 0; i < 480 && (host.path.type !== 'lunge' || host.d >= 180); i++)
    stepOnce(s);
  assert.equal(host.path.type, 'lunge');
  assert.ok(host.d < 180);
  draw();
  frame(4.66);
  assert.equal(
    rig.flight.children.filter((c) => c.visible && c !== wheel).length,
    11,
  );
  frame(5.41);
  assert.equal(wheel.parent, view);
  assert.equal(
    paper.view.getChildrenByLabel('icing molar', true).filter((c) => c.visible)
      .length,
    0,
  );
});

void test('a boss wound punches the clown through a drum and a double kick pushes the two cheeks apart before the live lid catches him', async (t) => {
  const { paper, rig, view, world, frame, rival, fit } = await mountShowground(
    t,
    2,
  );
  const { s, host, body } = rival();
  const clown = pieceOfShowground(view, 'cannon clown');
  const mesh = pieceOfShowground(view, 'snare').children.find(
    (c): c is ReturnType<typeof paintGrid> =>
      c.label === 'pressed clown' && 'geometry' in c,
  );
  if (!mesh) throw new Error('No pressed clown');
  frame(2);
  assert.equal(mesh.visible, false);
  host.hp--;
  paper.react(s);
  frame(2.15);
  assert.ok(pieceOfShowground(view, 'kicking boot').y < -14);
  frame(3);
  assert.equal(clown.visible, false);
  assert.equal(mesh.visible, true);
  const p = mesh.geometry.positions;
  const left = 2 * (14 * 6 + 4);
  const right = 2 * (14 * 6 + 9);
  const before = (p[right] ?? 0) - (p[left] ?? 0);
  paper.kick(-1);
  paper.kick(1);
  frame(3.09);
  assert.ok((p[right] ?? 0) - (p[left] ?? 0) > before + 16);
  assert.equal(mesh.geometry.positions, p);
  const delay = rig.finish(host.actor, body, world);
  assert.ok(delay && delay > 0.375);
  frame(3.25);
  assert.equal(world.getChildIndex(rig.flight), world.children.length - 2);
  assert.equal(pieceOfShowground(view, 'burst skin').visible, true);
  const lid = pieceOfShowground(body, 'lid');
  lid.rotation -= 0.31;
  world.rotation = 0.022;
  frame(3.465);
  const aim = lid.toGlobal({ x: 91, y: 0 });
  const hit = clown.toGlobal({ x: 0, y: 0 });
  closeToPin(hit.x, aim.x);
  closeToPin(hit.y, aim.y);
  frame(3.47);
  assert.equal(world.getChildIndex(rig.flight), world.children.length - 1);
  const release = world.toLocal(aim);
  fit(1280, 720);
  lid.rotation += 1;
  world.rotation = -0.016;
  frame(3.5);
  const origin = world.toLocal(rig.contact, view);
  closeToPin(origin.x, release.x);
  closeToPin(origin.y, release.y);
  frame(4.21);
  assert.equal(clown.visible, false);
});

void test('the copier pays both legs even at minimum spacing and spins the judge out of exactly one wig', async (t) => {
  const { paper, rig, view, frame, rival } = await mountShowground(t, 3);
  const sheets = view.getChildrenByLabel('rear copy');
  const pages = () => sheets.filter((p) => p.visible).length;
  paper.kick(1);
  frame(1);
  assert.equal(pages(), 0);
  rig.wreck(1);
  frame(1.72);
  for (let i = 0; i < 22; i++) {
    paper.kick(-1);
    paper.kick(1);
    frame(1.79 + i * 0.07);
    assert.equal(pages(), Math.min(12, 2 * (i + 1)));
  }
  frame(4);
  assert.equal(pages(), 5);
  assert.equal(view.getChildrenByLabel('rear copy').length, sheets.length);
  const { body } = rival();
  const wig = pieceOfShowground(body, 'wig');
  const seat = pieceOfShowground(body, 'seat');
  const hat = pieceOfShowground(rig.flight, 'purloined wig');
  frame(4.43);
  frame(4.72);
  assert.equal(wig.renderable, false);
  assert.ok(seat.zIndex > pieceOfShowground(body, 'belly').zIndex);
  assert.equal(hat.visible, true);
  if (!('texture' in hat)) throw new Error('Missing wig');
  assert.equal(rig.kept, hat.texture);
  frame(5.75);
  assert.equal(hat.parent, view);
  closeToPin(hat.x, pieceOfShowground(view, 'prize rump').x);
  closeToPin(hat.y, pieceOfShowground(view, 'prize rump').y - 14);
  assert.equal(seat.zIndex, 0);
  assert.equal(pages(), 0);
});

void test('a dissolving midway carries one machine across either mirror seam and keeps it above the lane after resizing', async (t) => {
  const { paper, rig, view, fit, frame } = await mountShowground(t, 2, 0.6);
  frame(0.54);
  assert.equal(view.visible, false);
  frame(0.73);
  closeToPin(view.alpha, 0.5);
  closeToPin(rig.flight.alpha, 0.5);
  rig.wreck(1);
  for (const [width, height] of [
    [390, 844],
    [844, 390],
    [1280, 720],
  ] as const) {
    const { lane, ground } = fit(width, height);
    const { span } = composePicture('carnival', width, ground, lane, 3);
    frame(1.71);
    const rest = view.x;
    for (const shift of [-span - 0.1, -span + 0.1, 0, span - 0.1, span + 0.1]) {
      frame(1.71, shift);
      closeToPin(view.x, rest + shift);
      assert.equal(paper.view.getChildrenByLabel('showground', true).length, 1);
      assert.ok(view.y + 100 * view.scale.y < lane);
    }
  }
});
