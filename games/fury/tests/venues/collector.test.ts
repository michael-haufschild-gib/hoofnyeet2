import assert from 'node:assert/strict';
import test, { type TestContext } from 'node:test';
import type { FuryAction } from '../../src/sim/def';
import { standardRoute, WAVES } from '../../src/sim/content/realms';
import { createFury } from '../../src/sim/sim';
import { stageKnockout } from '../../src/view/players/knockout';
import { commonPictures } from '../../src/view/pictures';
import { bossBout, bossLaunch, loadBarrel } from '../combat/late-cast';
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
  through(stop === 36 ? 284 : 271, other);
  through(stop === 36 ? 345 : 332, aim);
  assert.equal(host.bout?.move, 'spill');
  assert.equal(s.enemies.filter((e) => e.kind === 'shot').length, 0);
  return { ...rig, host, body, blinds, crank, through, returns, aim, other };
}

void test('the first live armored heart carries Brenda’s two prints through the shoe hold and back to its own blindfold', async (t) => {
  const { through, host, aim, lane, body, blinds, returns, art, cast } =
    await collect(t);
  through(434);
  assert.equal(findPerformer(body, 'loaded').visible, true);
  assert.equal(lane.getChildByLabel('wax seal', true)?.uid, undefined);
  const tin = lane.getChildrenByLabel('tin helmet').find((hat) => hat.x < 0);
  if (!tin) assert.fail('Missing cap on the leading heart');
  const cap = { x: tin.x, y: tin.y, scale: tin.scale.y };
  through(435);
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
  for (const tick of [435, 504, 534]) {
    through(tick);
    const bow = heart.toLocal({ x: 0, y: 0 }, wax);
    assert.ok(Math.abs(bow.x - 21.312) < 0.001);
    assert.ok(Math.abs(bow.y - 97.92) < 0.001);
  }
  through(535, aim);
  assert.deepEqual(returns, [host.uid]);
  through(535 + Math.round(CONTACT_TIME / STEP));
  assert.equal(findPerformer(heart, 'wax seal').uid, wax.uid);
  through(535 + flight - 1);
  const counter = findPerformer(lane, 'riposte');
  assert.equal(counter.children[0]?.uid, picture.uid);
  assert.equal(findPerformer(counter, 'wax seal').uid, wax.uid);
  assert.equal(heart.destroyed, true);
  through(535 + flight + 19);
  assert.equal(findPerformer(blinds, 'wax seal').uid, wax.uid);
  assert.equal(findPerformer(blinds, 'signed in blood').uid, blood.uid);
  through(629);
  assert.equal(counter.destroyed, true);
  assert.equal(picture.destroyed, true);
  assert.equal(wax.destroyed, false);
  cast.clear();
  assert.equal(wax.destroyed, true);
});

function angle(pin: Container) {
  const { a, b } = pin.getGlobalTransform();
  return Math.atan2(b, a);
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
  ...size: [number, number]
) {
  const rig = await collect(t, seed, rate);
  const { through, host, aim, other, blinds, crank, returns } = rig;
  const { show, lane, draw, sounds } = rig;
  const belt = findPerformer(crank, 'sausage belt');
  const grip = findPerformer(crank, 'last link');
  through(535, aim);
  through(535 + flight - 1);
  assert.equal(blinds.getChildByLabel('wax seal', true)?.uid, undefined);
  const stamp = findPerformer(lane, 'debt');
  let start = angle(blinds);
  let handle = angle(crank);
  let canopy = 0;
  let rotor = 0;
  let joins = 0;
  show.stage.layout = fitLayout(knockoutScreen(...size));
  const ticks =
    rate === 1
      ? Array.from({ length: 71 }, (_, i) => 559 + i)
      : [559, 569, 572, 579, 589, 599, 609, 619, 629];
  for (const tick of ticks) {
    if (tick === 572) through(tick, other);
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
    if (tick >= 579 && tick <= 609) {
      tied(belt, grip, stamp);
      joins++;
    }
    if (tick === 589) {
      const p = stamp.toGlobal({ x: 0, y: 0 });
      draw();
      assert.deepEqual(stamp.toGlobal({ x: 0, y: 0 }), p);
    }
  }
  assert.deepEqual(returns, [host.uid]);
  assert.equal(host.hp, 23);
  assert.equal(sounds.filter((s) => s === 'smack').length, 1);
  assert.equal(joins, rate === 1 ? 31 : 4);
  assert.ok(-host.side * canopy > 6.2 && Math.abs(canopy) < 6.4);
  assert.ok(host.side * rotor > 6.2 && Math.abs(rotor) < 6.4);
  assert.equal(belt.visible, false);
  assert.equal(stamp.parent?.uid, blinds.uid);
  assert.deepEqual([stamp.x, stamp.y], [0, 55]);
  assert.equal(lane.getChildrenByLabel('wax seal', true).length, 1);
  through(694, 'L', 'R');
  through(880, 'L', 'R');
  through(1131, other);
  through(1166);
  assert.deepEqual(returns, [host.uid, 2]);
  assert.equal(sounds.filter((s) => s === 'smack').length, 2);
  return host.side;
}

void test('the west crank winds the blindfold and keeps the seal below the short landscape plates through Cuckoo’s counter', async (t) => {
  assert.equal(await winding(t, 11, 1, 430, 235), -1);
});

void test('the opposite arm catches the same seal across a phone turn at twelve frames a second', async (t) => {
  assert.equal(await winding(t, 2, 10, 568, 320), 1);
});

async function release(t: TestContext, rate: number) {
  const rig = await collect(t, rate === 1 ? 11 : 2, rate);
  rig.through(564, rig.aim);
  rig.through(572, rig.other);
  rig.through(640);
  const stamp = findPerformer(rig.blinds, 'debt');
  let arm = angle(rig.crank);
  for (let tick = 640 + rate; tick <= 680; tick += rate) {
    rig.through(tick);
    const next = angle(rig.crank);
    assert.ok(Math.abs(increment(next - arm)) < 0.3 * rate);
    arm = next;
    clearSeal(stamp, rig.show.stage.layout);
  }
  return rig.host.side;
}

void test('a late west return frees the wrist without a half-turn jump', async (t) => {
  assert.equal(await release(t, 1), -1);
});

void test('the late east return keeps the same crank clear at thirty frames per second', async (t) => {
  assert.equal(await release(t, 4), 1);
});

void test('an ordinary good hit leaves the seal off the later perfect shot even after a direct boss hit', async (t) => {
  const { lane, host, aim, other, through, body, returns } = await collect(t);
  assert.equal(host.hp, 24);
  through(514, aim);
  through(582, other);
  through(620, aim);
  assert.equal(host.hp, 22);
  through(768, 'L', 'R');
  through(955, 'L', 'R');
  through(1069);
  const heart = findPerformer(lane, 'beatingHeart');
  assert.equal(heart.getChildByLabel('wax seal', true)?.uid, undefined);
  through(1169, aim);
  through(1206, other);
  through(1270);
  assert.deepEqual(returns, [host.uid, 2]);
  assert.equal(body.getChildByLabel('wax seal', true)?.uid, undefined);
});

void test('the Meat Copter intercepts the same heart at the muzzle without marking Organ Cart', async (t) => {
  const { lane, host, through, body, returns, s } = await collect(t);
  s.tally.hits = 60;
  s.tally.lastSpecial = { atHit: 40, uses: 2 };
  s.tally.drawnSpecial = 'copter';
  through(381, 'S');
  through(435);
  const round = findPerformer(lane, 'beatingHeart');
  const seal = findPerformer(round, 'wax seal');
  through(436);
  assert.equal(
    findPerformer(lane, 'interception').getChildByLabel('beatingHeart', true)
      ?.uid,
    round.uid,
  );
  through(563);
  assert.equal(round.destroyed, true);
  assert.equal(seal.destroyed, true);
  assert.equal(host.hp, 24);
  assert.deepEqual(returns, []);
  assert.equal(body.getChildByLabel('wax seal', true)?.uid, undefined);
});

void test('a whiff lets the marked heart reach Buttercup while Cuckoo’s returned gear cannot pay the debt', async (t) => {
  const { body, host, through, returns, aim, other, lane, s } =
    await collect(t);
  through(504, aim);
  const seal = findPerformer(lane, 'wax seal');
  through(582, other);
  through(630);
  assert.equal(s.tally.hurts, 1);
  assert.equal(host.hp, 24);
  assert.equal(seal.destroyed, true);
  through(633, aim);
  through(768, 'L', 'R');
  through(955, 'L', 'R');
  through(1206, other);
  through(1229);
  assert.deepEqual(returns, [2]);
  assert.equal(body.getChildByLabel('wax seal', true)?.uid, undefined);
});

void test('an in-flight reset destroys the stamped round and Again launches one fresh seal', async (t) => {
  const { lane, cast, through, aim, extras } = await collect(t);
  through(535, aim);
  through(549);
  const old = findPerformer(lane, 'wax seal');
  assert.equal(
    findPerformer(lane, 'riposte').getChildByLabel('wax seal', true)?.uid,
    old.uid,
  );
  extras.clear();
  cast.clear();
  assert.equal(old.destroyed, true);
  const { s, host } = bossBout(36, 11, 1500, [], 1);
  for (let i = 1; i <= 435; i++) {
    if (i === 284) playButtons(s, 'R');
    else if (i === 345) playButtons(s, 'L');
    else playButtons(s);
  }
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
  through(420);
  assert.equal(s.enemies.find((e) => e.actor === 'beatingHeart')?.hard, true);
  const heart = findPerformer(lane, 'beatingHeart');
  assert.equal(heart.getChildByLabel('wax seal', true)?.uid, undefined);
  assert.equal(body.getChildByLabel('sausage belt', true)?.uid, undefined);
});

void test('the same armored heart on a staged loaded guest of Father Floss carries no deed', (t) => {
  const tour = standardRoute();
  const route = tour.slice(1).concat(tour.slice(0, 1));
  const resume = bossBout(36).s.checkpoint;
  const s = createFury({ seed: 11, route, resume });
  s.phase = 'wave';
  s.wave = WAVES - 1;
  for (let i = 0; i < 60 && !s.enemies.length; i++) playButtons(s);
  const cart = s.enemies.find((e) => e.actor === 'organCart');
  if (!cart) assert.fail('missing guest');
  assert.equal(cart.bout?.kind, 'second');
  loadBarrel(cart);
  assert.equal(bossLaunch(s, cart).owner, cart.uid);
  assert.equal(s.enemies[0]?.actor, 'floss');
  assert.equal(s.enemies.find((e) => e.actor === 'beatingHeart')?.hard, true);
  letteringCanvas(t);
  const { cast, lane } = rehearseClimax(t, s, 290);
  cast.update(s, s.time, STEP, 290);
  const guest = findPerformer(lane, 'beatingHeart');
  assert.equal(guest.getChildByLabel('wax seal', true)?.uid, undefined);
});
