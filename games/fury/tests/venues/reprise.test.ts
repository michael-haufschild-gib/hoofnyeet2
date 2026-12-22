import assert from 'node:assert/strict';
import test, { type TestContext } from 'node:test';
import { defaultFurySave } from '../../src/save/save';
import type { FuryAction } from '../../src/sim/def';
import { createFury } from '../../src/sim/sim';
import { optionsFor, planRun } from '../../src/ui/selection';
import { headlinerPath } from '../../src/view/players/program';
import { fitLayout } from '../../src/view/stage';
import { playButtons } from '../combat/entrants';
import { rehearseClimax } from '../convoy/press-stage';
import { findPerformer } from '../headliners/rehearsal';
import { knockoutScreen } from '../interval/knockout';
import { perfectBot, playFury } from '../support/fury-bot';
import { letteringCanvas } from '../support/lettering';
import { isPaintedSprite, theatre } from '../support/theatre';

type Part = ReturnType<typeof findPerformer>;
const zero = { x: 0, y: 0 };

async function rematch(t: TestContext, seed: number, stride: number) {
  const save = defaultFurySave();
  const s = createFury(
    optionsFor(planRun({ freeLevel: 157 }, save, seed), save),
  );
  playFury(s, (frame) => frame.phase === 'boss');
  assert.equal(s.enemies[0]?.actor, 'organCart');
  assert.equal(s.enemies[1]?.actor, 'cuckoo');
  letteringCanvas(t);
  const stage = rehearseClimax(t, s, 290);
  const { art, lane, show, draw, dispatch } = stage;
  theatre(t, 864, 576);
  for (const actor of ['organCart', 'cuckoo'] as const)
    await art.load(headlinerPath(actor));
  await art.load('/art/carnage/heart.webp');
  await art.load('/art/carnage/splat.webp');
  await art.load('/art/carnage/sausage.webp');
  const resize = (w: number, h: number) => {
    show.stage.layout = fitLayout(knockoutScreen(w, h));
    draw();
  };
  resize(320, 568);
  const cart = findPerformer(lane, 'organCart');
  const crank = findPerformer(cart, 'crank');
  const jaw = findPerformer(cart, 'grin');
  const bow = findPerformer(cart, 'blinders');
  const teeth = findPerformer(jaw, 'bottom teeth');
  const start = s.step;
  const returns: number[] = [];
  const exits: string[] = [];
  function to(tick: number) {
    while (s.step < start + tick) {
      const keys: FuryAction[] = [];
      perfectBot(s, (a) => keys.push(a));
      const events = playButtons(s, ...keys);
      dispatch(events);
      for (const e of events) {
        if (e.type === 'hit' && e.returned !== undefined) returns.push(e.uid);
        if (e.type === 'kill' && e.kind === 'boss') exits.push(e.actor);
      }
      if ((s.step - start) % stride === 0 || s.step === start + tick) draw();
    }
  }
  to(450);
  const round = s.enemies.find((e) => e.actor === 'beatingHeart');
  assert.equal(round?.hard, true);
  assert.equal(round?.owner, s.enemies[0]?.uid);
  const pitch = findPerformer(lane, 'beatingHeart');
  const shot = pitch.children[0];
  assert.ok(isPaintedSprite(shot));
  assert.equal(shot.texture.uid, art.actor('beatingHeart').uid);
  return {
    ...stage,
    cart,
    crank,
    jaw,
    bow,
    teeth,
    shot,
    pitch,
    to,
    returns,
    exits,
    resize,
  };
}

function faceInside(shot: Part, layout: ReturnType<typeof fitLayout>) {
  const { span, board, ground, zoom } = layout;
  const rail = board.plateY + 13 * board.plateScale;
  // Project the actual crying eyes and teeth on the 288px cutout.
  for (const x of [-91, 91]) {
    for (const y of [-42, 76]) {
      const p = shot.toGlobal({ x, y });
      assert.ok(Math.abs(p.x) < span && p.y < 0);
      assert.ok(ground + zoom * p.y > rail);
    }
  }
}

function bitten(jaw: Part, bow: Part, teeth: Part, shot: Part) {
  const p = jaw.toLocal(zero, shot);
  assert.ok(Math.abs(p.x) < 1 && p.y < -32 && p.y > -50);
  assert.equal(teeth.parent?.uid, jaw.uid);
  assert.equal(teeth.visible, true);
  assert.ok(
    jaw.children.indexOf(teeth) >
      jaw.children.indexOf(findPerformer(jaw, 'hitchhiker')),
  );
  assert.ok(bow.toLocal(zero, shot).y > 83);
}

void test('the armored heart hangs on through a phone turn and runs the left crank backwards before Cart falls first', async (t) => {
  const {
    to,
    crank,
    cart,
    shot,
    lane,
    returns,
    draw,
    show,
    resize,
    jaw,
    bow,
    teeth,
    exits,
    s,
  } = await rematch(t, 1, 2);
  const uid = s.enemies[0]?.uid;
  const cog = s.enemies[1]?.uid;
  assert.equal(s.enemies[0]?.side, -1);
  to(567);
  assert.deepEqual(returns, [uid]);
  assert.equal(cart.getChildByLabel('hitchhiker', true), null);
  const from = shot.toGlobal(zero);
  to(568);
  const hit = shot.toGlobal(zero);
  assert.ok(Math.hypot(from.x - hit.x, from.y - hit.y) < 15);
  to(570);
  const rider = findPerformer(crank, 'hitchhiker');
  assert.equal(rider.children[0]?.uid, shot.uid);
  const seal = findPerformer(rider, 'wax seal');
  let previous = crank.rotation;
  let turn = 0;
  for (let tick = 572; tick <= 650; tick += 2) {
    if (tick === 588) resize(430, 235);
    to(tick);
    const change = crank.rotation - previous;
    turn += Math.atan2(Math.sin(change), Math.cos(change));
    previous = crank.rotation;
    faceInside(shot, show.stage.layout);
    if (tick === 614) {
      const pose = shot.toGlobal(zero);
      draw();
      assert.deepEqual(shot.toGlobal(zero), pose);
    }
  }
  assert.ok(turn > 5.8 && turn < 7.7);
  assert.deepEqual(returns, [uid]);
  to(1079);
  assert.deepEqual(returns, [uid, cog]);
  assert.equal(lane.getChildrenByLabel('hitchhiker', true).length, 1);
  to(1843);
  assert.deepEqual(exits, ['organCart']);
  assert.equal(rider.parent?.uid, crank.uid);
  to(1848);
  assert.equal(rider.parent?.uid, crank.uid);
  to(1877);
  bitten(jaw, bow, teeth, shot);
  faceInside(shot, show.stage.layout);
  to(1981);
  assert.deepEqual(exits, ['organCart']);
  assert.equal(findPerformer(jaw, 'wax seal').uid, seal.uid);
  bitten(jaw, bow, teeth, shot);
  to(2118);
  assert.deepEqual(exits, ['organCart', 'cuckoo']);
  assert.equal(shot.destroyed, true);
});

void test('Cuckoo going into the press first leaves the right heart cranking until the actual winning kick', async (t) => {
  const { to, crank, shot, resize, exits, jaw, bow, teeth, s, show } =
    await rematch(t, 15, 8);
  assert.equal(s.enemies[0]?.side, 1);
  to(638);
  const rider = findPerformer(crank, 'hitchhiker');
  assert.equal(rider.children[0]?.uid, shot.uid);
  faceInside(shot, show.stage.layout);
  to(1960);
  assert.deepEqual(exits, ['cuckoo']);
  assert.equal(rider.parent?.uid, crank.uid);
  assert.equal(teeth.visible, false);
  resize(568, 320);
  to(2164);
  assert.deepEqual(exits, ['cuckoo', 'organCart']);
  assert.equal(rider.parent?.uid, crank.uid);
  to(2198);
  bitten(jaw, bow, teeth, shot);
  faceInside(shot, show.stage.layout);
  to(2224);
  assert.equal(shot.destroyed, true);
});

void test('intercepting the first heart earns no second chance from the gear or unarmored reloads', async (t) => {
  const { to, cart, pitch, teeth, s, returns, exits } = await rematch(t, 6, 4);
  const bird = s.enemies[1]?.uid;
  const stamp = findPerformer(pitch, 'wax seal');
  const principal = s.enemies[0]?.uid;
  to(640);
  assert.deepEqual(returns, []);
  assert.equal(stamp.destroyed, true);
  to(1079);
  assert.deepEqual(returns, [principal, bird]);
  to(1820);
  assert.deepEqual(exits, ['cuckoo', 'organCart']);
  assert.equal(cart.getChildByLabel('hitchhiker', true), null);
  assert.equal(teeth.visible, false);
});

void test('the jaw can cross a full rotation during the throw without flipping the passenger', async (t) => {
  const { to, exits, shot } = await rematch(t, 10, 4);
  to(2222);
  assert.deepEqual(exits, ['organCart']);
  let previous = 0;
  for (let tick = 2229; tick <= 2254; tick++) {
    to(tick);
    const m = shot.getGlobalTransform();
    const tilt = Math.atan2(-m.c, m.d);
    assert.ok(Math.abs(tilt - previous) < 0.36);
    previous = tilt;
  }
});
