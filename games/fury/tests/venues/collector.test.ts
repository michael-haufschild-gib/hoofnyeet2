import assert from 'node:assert/strict';
import test, { type TestContext } from 'node:test';
import type { FuryAction } from '../../src/sim/def';
import { standardRoute, WAVES } from '../../src/sim/content/realms';
import { createFury } from '../../src/sim/sim';
import { stageKnockout } from '../../src/view/players/knockout';
import { commonPictures } from '../../src/view/pictures';
import { bossBout } from '../combat/late-cast';
import { playButtons } from '../combat/entrants';
import { rehearseClimax } from '../convoy/press-stage';
import { findPerformer } from '../headliners/rehearsal';
import { isPaintedSprite, theatre } from '../support/theatre';
import { letteringCanvas } from '../support/lettering';
import { headlinerPath } from '../../src/view/players/program';
import { fitLayout } from '../../src/view/stage';
import { knockoutScreen } from '../interval/knockout';
import { CONTACT_TIME } from '../../src/view/pony/strike';
import { COUNTER_FLIGHT } from '../../src/view/headliners/counter';
import { STEP } from '../../src/sim/tuning';

type Container = ReturnType<typeof findPerformer>;
const flight = Math.round((CONTACT_TIME + COUNTER_FLIGHT) / STEP);

async function collect(t: TestContext, seed = 11, rate = 1, stop = 36) {
  letteringCanvas(t);
  const { s, host } = bossBout(stop, seed);
  const rig = rehearseClimax(t, s, 290);
  theatre(t, 864, 576);
  await rig.art.load(headlinerPath('organCart'));
  for (const part of ['heart', 'splat', 'sausage']) {
    const path = '/art/carnage/' + part + '.webp';
    assert.equal(commonPictures(s).includes(path), true);
    await rig.art.load(path);
  }
  const { draw, dispatch, show, lane } = rig;
  show.stage.layout = fitLayout(knockoutScreen(320, 568));
  const start = s.step;
  draw();
  const body = findPerformer(lane, 'organCart');
  const blinds = findPerformer(body, 'blinders');
  const crank = findPerformer(body, 'crank');

  const returns: number[] = [];
  const aim: FuryAction = host.side === 1 ? 'R' : 'L';
  const other: FuryAction = host.side === 1 ? 'L' : 'R';
  function through(tick: number, ...actions: FuryAction[]) {
    const count = tick - (s.step - start);
    for (let frame = 1; frame <= count; frame++) {
      const events =
        frame === count ? playButtons(s, ...actions) : playButtons(s);
      dispatch(events);
      for (const e of events) {
        if (e.type === 'hit' && e.returned !== undefined) returns.push(e.uid);
        if (e.type === 'kill' && e.kind === 'shot' && e.grade !== 'perfect')
          stageKnockout(show, e, s);
      }
      if (frame === count || (s.step - start) % rate === 0) draw();
    }
    assert.equal(s.step - start, tick);
  }
  return { ...rig, host, body, blinds, crank, through, returns, aim, other };
}

void test('the first live armored heart carries Brenda’s two prints through the shoe hold and back to its own blindfold', async (t) => {
  const { through, host, aim, lane, body, blinds, returns, art, cast } =
    await collect(t);
  through(131);
  assert.equal(findPerformer(body, 'loaded').visible, true);
  assert.equal(lane.getChildByLabel('wax seal', true)?.uid, undefined);
  const tin = lane.getChildrenByLabel('tin helmet').find((hat) => hat.x < 0);
  if (!tin) assert.fail('Missing cap on the leading heart');
  const cap = { x: tin.x, y: tin.y, scale: tin.scale.y };
  through(132);
  const heart = findPerformer(lane, 'beatingHeart');
  assert.ok(tin.zIndex > heart.zIndex);
  assert.ok(Math.hypot(tin.x - cap.x, tin.y - cap.y) < 0.001);
  assert.equal(tin.scale.y, cap.scale);
  const wax = findPerformer(heart, 'wax seal');
  const blood = findPerformer(heart, 'signed in blood');
  const picture = heart.children[0];
  assert.ok(
    isPaintedSprite(picture) && isPaintedSprite(wax) && isPaintedSprite(blood),
  );
  assert.equal(picture.texture.uid, art.actor('beatingHeart').uid);
  assert.equal(wax.texture.uid, art.common('carnage/heart').uid);
  assert.equal(blood.texture.uid, art.common('carnage/splat').uid);
  assert.ok(Math.abs(heart.height - 66.6) < 0.001);
  for (const tick of [132, 201, 235]) {
    through(tick);
    const bow = heart.toLocal({ x: 0, y: 0 }, wax);
    assert.ok(Math.abs(bow.x - 21.312) < 0.001);
    assert.ok(Math.abs(bow.y - 97.92) < 0.001);
  }
  through(236, aim);
  assert.deepEqual(returns, [host.uid]);
  through(236 + Math.round(CONTACT_TIME / STEP));
  assert.equal(findPerformer(heart, 'wax seal').uid, wax.uid);
  through(236 + flight - 1);
  const counter = findPerformer(lane, 'riposte');
  assert.equal(counter.children[0]?.uid, picture.uid);
  assert.equal(findPerformer(counter, 'wax seal').uid, wax.uid);
  assert.equal(heart.destroyed, true);
  through(236 + flight + 19);
  assert.equal(findPerformer(blinds, 'wax seal').uid, wax.uid);
  assert.equal(findPerformer(blinds, 'signed in blood').uid, blood.uid);
  through(330);
  assert.equal(counter.destroyed, true);
  assert.equal(picture.destroyed, true);
  assert.equal(wax.destroyed, false);
  cast.clear();
  assert.equal(wax.destroyed, true);
});

function angle(pin: Container) {
  const a = pin.toGlobal({ x: 0, y: 0 });
  const b = pin.toGlobal({ x: 1, y: 0 });
  return Math.atan2(b.y - a.y, b.x - a.x);
}

function increment(turn: number) {
  return Math.atan2(Math.sin(turn), Math.cos(turn));
}

function tied(belt: Container, grip: Container, wax: Container) {
  assert.ok(isPaintedSprite(belt) && belt.visible);
  const begin = grip.toLocal({ x: 0, y: 0 }, belt);
  const end = wax.toLocal({ x: belt.texture.width, y: 0 }, belt);
  assert.ok(Math.hypot(begin.x, begin.y) < 0.001);
  assert.ok(Math.hypot(end.x, end.y) < 0.001);
}

function clearSeal(wax: Container, layout: ReturnType<typeof fitLayout>) {
  const { ground, zoom, board, span } = layout;
  const rail = board.plateY + 13 * board.plateScale;
  for (const [x, y] of [
    [39, 12.5],
    [17, 25.5],
  ] as const) {
    for (const i of [-1, 1])
      for (const j of [-1, 1]) {
        const p = wax.toGlobal({ x: x * i, y: y * j });
        assert.ok(Math.abs(p.x) > 125 && Math.abs(p.x) < span);
        assert.ok(ground + p.y * zoom > rail);
      }
  }
}

async function winding(
  t: TestContext,
  seed: number,
  rate: number,
  width: number,
  height: number,
) {
  const {
    through,
    host,
    aim,
    other,
    blinds,
    crank,
    returns,
    show,
    lane,
    draw,
    sounds,
  } = await collect(t, seed, rate);
  const belt = findPerformer(crank, 'sausage belt');
  const grip = findPerformer(crank, 'last link');
  through(236, aim);
  through(236 + flight - 1);
  assert.equal(blinds.getChildByLabel('wax seal', true)?.uid, undefined);
  const stamp = findPerformer(lane, 'debt');
  let start = angle(blinds);
  let handle = angle(crank);
  let canopy = 0;
  let rotor = 0;
  let joins = 0;
  show.stage.layout = fitLayout(knockoutScreen(width, height));
  const ticks =
    rate === 1
      ? Array.from({ length: 71 }, (_, i) => 260 + i)
      : [260, 270, 273, 280, 290, 300, 310, 320, 330];
  for (const tick of ticks) {
    if (tick === 273) through(tick, other);
    else through(tick);
    const next = angle(blinds);
    const swing = angle(crank);
    canopy += increment(next - start);
    rotor += increment(swing - handle);
    assert.ok(Math.abs(increment(next - start)) < Math.PI * 0.82);
    assert.ok(Math.abs(increment(swing - handle)) < Math.PI * 0.86);
    start = next;
    handle = swing;
    clearSeal(stamp, show.stage.layout);
    if (tick >= 280 && tick <= 310) {
      tied(belt, grip, stamp);
      joins++;
    }
    if (tick === 290) {
      const p = stamp.toGlobal({ x: 0, y: 0 });
      draw();
      assert.deepEqual(stamp.toGlobal({ x: 0, y: 0 }), p);
    }
  }
  assert.deepEqual(returns, [host.uid, 2]);
  assert.equal(host.hp, 25);
  assert.equal(sounds.filter((s) => s === 'smack').length, 2);
  assert.equal(joins, rate === 1 ? 31 : 4);
  assert.ok(-host.side * canopy > 6.2 && Math.abs(canopy) < 6.4);
  assert.ok(host.side * rotor > 6.2 && Math.abs(rotor) < 6.4);
  assert.equal(belt.visible, false);
  assert.equal(stamp.parent?.uid, blinds.uid);
  assert.deepEqual([stamp.x, stamp.y], [0, 55]);
  assert.equal(lane.getChildrenByLabel('wax seal', true).length, 1);
  return host.side;
}

void test('the west crank winds the blindfold and keeps the seal below the short landscape plates through Cuckoo’s counter', async (t) => {
  assert.equal(await winding(t, 11, 1, 430, 235), -1);
});

void test('the opposite arm catches the same seal across a phone turn at twelve frames a second', async (t) => {
  assert.equal(await winding(t, 2, 10, 568, 320), 1);
});

void test('an ordinary good hit leaves the seal off the later perfect shot even after a direct boss hit', async (t) => {
  const { lane, host, aim, other, through, body, returns } = await collect(t);
  through(215, aim);
  through(273, other);
  through(321, aim);
  assert.equal(host.hp, 24);
  through(433, 'L', 'R');
  through(545, 'L', 'R');
  through(622);
  assert.equal(
    findPerformer(lane, 'beatingHeart').getChildByLabel('wax seal', true)?.uid,
    undefined,
  );
  through(722, aim);
  through(789);
  assert.deepEqual(returns, [2, host.uid]);
  assert.equal(body.getChildByLabel('wax seal', true)?.uid, undefined);
});

void test('the Meat Copter intercepts the same heart at the muzzle without marking Organ Cart', async (t) => {
  const { lane, host, through, body, returns, s } = await collect(t);
  s.tally.hits = 60;
  s.tally.lastSpecial = { atHit: 40, uses: 2 };
  s.tally.drawnSpecial = 'copter';
  through(78, 'S');
  through(132);
  const round = findPerformer(lane, 'beatingHeart');
  const seal = findPerformer(round, 'wax seal');
  through(133);
  assert.equal(
    findPerformer(lane, 'interception').getChildByLabel('beatingHeart', true)
      ?.uid,
    round.uid,
  );
  through(260);
  assert.equal(round.destroyed, true);
  assert.equal(seal.destroyed, true);
  assert.equal(host.hp, 26);
  assert.deepEqual(returns, []);
  assert.equal(body.getChildByLabel('wax seal', true)?.uid, undefined);
});

void test('a whiff lets the marked heart reach Buttercup while Cuckoo’s returned gear cannot pay the debt', async (t) => {
  const { body, host, through, returns, aim, other, lane } = await collect(t);
  through(205, aim);
  const seal = findPerformer(lane, 'wax seal');
  through(273, other);
  through(331);
  assert.deepEqual(returns, [2]);
  assert.equal(host.hp, 26);
  assert.equal(seal.destroyed, true);
  assert.equal(body.getChildByLabel('wax seal', true)?.uid, undefined);
});

void test('an in-flight reset destroys the stamped round and Again launches one fresh seal', async (t) => {
  const { lane, cast, through, aim, extras } = await collect(t);
  through(236, aim);
  through(250);
  const old = findPerformer(lane, 'wax seal');
  assert.equal(
    findPerformer(lane, 'riposte').getChildByLabel('wax seal', true)?.uid,
    old.uid,
  );
  extras.clear();
  cast.clear();
  assert.equal(old.destroyed, true);
  const { s, host } = bossBout(36, 11, 1500, [], 1);
  for (let i = 0; i < 132; i++) playButtons(s);
  cast.update(s, s.time, STEP, 290);
  const fresh = findPerformer(lane, 'wax seal');
  assert.notEqual(fresh.uid, old.uid);
  assert.equal(lane.getChildrenByLabel('wax seal', true).length, 1);
  assert.equal(
    cast.headliner(host.uid)?.getChildByLabel('wax seal', true)?.uid,
    undefined,
  );
  cast.clear();
  assert.equal(fresh.destroyed, true);
});

void test('the same armored Organ Cart pitch on level sixty-one carries no farm debt', async (t) => {
  const { lane, through, s, body } = await collect(t, 11, 1, 60);
  through(127);
  assert.equal(s.enemies.find((e) => e.actor === 'beatingHeart')?.hard, true);
  assert.equal(
    findPerformer(lane, 'beatingHeart').getChildByLabel('wax seal', true)?.uid,
    undefined,
  );
  assert.equal(body.getChildByLabel('sausage belt', true)?.uid, undefined);
});

void test('the same armored heart on a reordered bill as Father Floss’s guest carries no deed', (t) => {
  const tour = standardRoute();
  const route = tour.slice(1).concat(tour.slice(0, 1));
  const resume = bossBout(36).s.checkpoint;
  const s = createFury({ seed: 11, route, resume });
  s.phase = 'wave';
  s.wave = WAVES - 1;
  for (
    let i = 0;
    i < 270 && !s.enemies.some((e) => e.actor === 'beatingHeart');
    i++
  )
    playButtons(s);
  assert.equal(s.enemies[0]?.actor, 'floss');
  assert.equal(s.enemies.find((e) => e.actor === 'beatingHeart')?.hard, true);
  letteringCanvas(t);
  const { cast, lane } = rehearseClimax(t, s, 290);
  cast.update(s, s.time, STEP, 290);
  const guest = findPerformer(lane, 'beatingHeart');
  assert.equal(guest.getChildByLabel('wax seal', true)?.uid, undefined);
});
