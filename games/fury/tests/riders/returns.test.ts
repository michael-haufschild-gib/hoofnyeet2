import assert from 'node:assert/strict';
import test, { type TestContext } from 'node:test';
import { HOME_CASTS } from '../../src/sim/content/companies';
import { createFury } from '../../src/sim/sim';
import { STEP } from '../../src/sim/tuning';
import { Popups } from '../../src/view/popups';
import { fitLayout } from '../../src/view/stage';
import { letteringCanvas } from '../support/lettering';
import { Litter } from '../../src/view/arena/litter';
import { directCombat } from '../../src/view/director';
import { COUNTER_FLIGHT } from '../../src/view/headliners/counter';
import { stagePin } from '../../src/view/openers/first/cameo';
import { playButtons } from '../combat/entrants';
import { counterStage } from '../headliners/rehearsal';
import { stepOnce } from '../support/fury-bot';

function carnival(t: TestContext) {
  const seed = 11;
  const resume = { ...createFury({ seed }).checkpoint, stop: 2 };
  const s = createFury({ seed, resume });
  for (let i = 0; i < 540; i++) stepOnce(s);
  const shot = s.enemies.find((e) => e.actor === 'tomato');
  const rabbit = s.enemies.find((e) => e.uid === shot?.owner);
  if (!shot || !rabbit) throw new Error('Level three lost the opening tomato');
  assert.equal(rabbit.actor, 'magicRabbit');
  return { ...counterStage(t), s, shot, rabbit };
}

function contact(scene: ReturnType<typeof carnival>, action?: 'L' | 'R') {
  const { s, show, cast, pony } = scene;
  cast.update(s, s.time, STEP, 290);
  const events = action ? playButtons(s, action) : playButtons(s);
  for (const ev of events) {
    if (ev.type === 'kick') cast.blows.expect(ev);
    if (ev.type === 'hit') cast.contact(pony, s, ev);
    if (ev.type === 'kill' || ev.type === 'coins')
      directCombat(show, s, ev, events);
  }
  cast.update(s, s.time, STEP, 290);
  return events;
}

function kick(scene: ReturnType<typeof carnival>) {
  return contact(scene, scene.shot.side === 1 ? 'R' : 'L');
}

function release(scene: ReturnType<typeof carnival>) {
  const { s, cast } = scene;
  for (let i = 0; i < 8; i++) {
    stepOnce(s);
    cast.update(s, s.time, STEP, 290);
  }
}

void test('level three holds the rabbit and its splat until the same tomato flies back from Buttercup and lands', (t) => {
  const scene = carnival(t);
  const { rabbit, shot, lane, extras, cast, sounds, flung } = scene;
  const events = kick(scene);
  assert.deepEqual(
    events.filter((e) => e.type === 'kill').map((e) => [e.actor, e.cause]),
    [
      ['tomato', 'kick'],
      ['magicRabbit', 'return'],
    ],
  );
  assert.deepEqual(flung, []);
  assert.deepEqual(sounds, ['kill-shot']);
  const mark = cast.where(rabbit.uid);
  if (!mark) throw new Error('The rabbit left before the return');
  assert.equal(cast.blows.held(shot.uid), true);
  release(scene);
  const flight = stagePin(lane, 'counter round');
  const fruit = stagePin(flight, 'riposte');
  const start = fruit.x;
  assert.equal(cast.where(shot.uid), null);
  extras.update(COUNTER_FLIGHT / 2);
  assert.ok(fruit.x < start && fruit.x > mark.x);
  assert.deepEqual(cast.where(rabbit.uid), mark);
  assert.deepEqual(flung, []);
  assert.deepEqual(sounds, ['kill-shot']);
  const debris = lane.addChild(new Litter().view);
  debris.zIndex = stagePin(lane, 'magicRabbit').zIndex;
  extras.update(COUNTER_FLIGHT / 2 + 0.001);
  lane.sortChildren();
  assert.ok(lane.getChildIndex(flight) > lane.getChildIndex(debris));
  assert.ok(Math.hypot(fruit.x - mark.x, fruit.y - mark.y) < 0.05);
  assert.equal(stagePin(flight, 'counter impact').visible, true);
  assert.equal(cast.where(rabbit.uid), null);
  assert.deepEqual(flung, ['magicRabbit']);
  assert.equal(sounds.filter((sound) => sound === 'kill-splat').length, 1);
  assert.equal(sounds.at(-1), 'coins-few');
  extras.update(0.3);
  assert.equal(flight.destroyed, true);
  assert.deepEqual(flung, ['magicRabbit']);
});

void test('every thrower takes its own projectile at the painted centre on both sides even when a slow frame skips over impact', (t) => {
  const pairs = new Set<string>();
  for (const { cast, shot } of HOME_CASTS)
    for (const actor of cast.thrower) {
      for (const side of [-1, 1] as const) {
        const scene = carnival(t);
        scene.rabbit.actor = actor;
        scene.shot.actor = shot;
        for (const e of [scene.shot, scene.rabbit]) {
          e.side = side;
          e.x = side * e.d;
        }
        kick(scene);
        const { extras, lane, flung, sounds } = scene;
        const mark = scene.cast.where(scene.rabbit.uid);
        if (!mark)
          throw new Error(actor + ' vanished before the shot left the heel');
        release(scene);
        const round = stagePin(lane, 'counter round');
        const fruit = stagePin(round, 'riposte');
        const x = fruit.x;
        extras.update(1 / 15);
        assert.ok(side * (fruit.x - x) > 1);
        extras.update(1 / 15);
        assert.equal(flung.length, 0);
        assert.deepEqual(sounds, [
          shot === 'bouquet' ? 'kill-bouquet' : 'kill-shot',
        ]);
        extras.update(1 / 15);
        assert.ok(Math.hypot(fruit.x - mark.x, fruit.y - mark.y) < 0.05, actor);
        assert.equal(flung.length, 1);
        assert.equal(scene.cast.where(scene.rabbit.uid), null);
        assert.equal(scene.cast.counters.waiting.size, 0);
        extras.update(0.25);
        assert.equal(round.destroyed, true);
        pairs.add(actor + ' ' + shot + ' ' + side);
      }
    }
  assert.equal(pairs.size, 24);
});

void test('a late tomato hit leaves the living rabbit onstage without a phantom return', (t) => {
  const scene = carnival(t);
  const { s, shot, cast, rabbit, lane, flung, extras } = scene;
  while (shot.d > 74 && s.step < 600) stepOnce(s);
  const events = kick(scene);
  assert.deepEqual(
    events.filter((e) => e.type === 'kill').map((e) => e.actor),
    ['tomato'],
  );
  release(scene);
  extras.update(0.4);
  assert.equal(lane.getChildByLabel('counter round'), null);
  assert.ok((cast.where(rabbit.uid)?.x ?? 0) < -150);
  assert.deepEqual(flung, ['tomato']);
});

void test('Dung Fu sends a late tomato into the rabbit on contact across two activation timings', (t) => {
  for (const delay of [0, 8]) {
    const scene = carnival(t);
    const { s, cast, extras, lane, rabbit, flung } = scene;
    s.tally.hits = 10;
    s.tally.lastSpecial = { atHit: 5, uses: 1 };
    s.tally.drawnSpecial = 'dung';
    for (let i = 0; i < delay; i++) stepOnce(s);
    const hit = playButtons(s, 'S');
    assert.equal(hit.find((e) => e.type === 'special')?.id, 'dung');
    while (s.step < 575) stepOnce(s);
    const kills = contact(scene).filter((e) => e.type === 'kill');
    assert.deepEqual(
      kills.map((e) => [e.uid, e.cause]),
      [
        [scene.shot.uid, 'special'],
        [rabbit.uid, 'return'],
      ],
    );
    assert.deepEqual(flung, []);
    release(scene);
    const flight = stagePin(lane, 'counter round');
    extras.update(COUNTER_FLIGHT - 0.001);
    assert.deepEqual(flung, []);
    extras.update(0.003);
    assert.equal(cast.where(rabbit.uid), null);
    assert.deepEqual(flung, ['magicRabbit']);
    extras.update(0.3);
    assert.equal(flight.destroyed, true);
  }
});

void test('a return keeps its own ticket when a second thrower stands in front and a later tomato is still airborne', (t) => {
  const scene = carnival(t);
  const { shot, rabbit, cast, s, extras, flung } = scene;
  const bystander = {
    ...rabbit,
    uid: ++s.uid,
    path: { type: 'hold' as const, d: 175 },
  };
  const second = { ...shot, uid: ++s.uid, at: shot.at + 0.6 };
  s.enemies.push(bystander, second);
  const events = kick(scene);
  assert.deepEqual(
    events.filter((e) => e.type === 'kill').map((e) => e.uid),
    [shot.uid, rabbit.uid],
  );
  assert.equal(cast.counters.target(second.uid), undefined);
  assert.equal(cast.counters.waiting.has(bystander.uid), false);
  release(scene);
  extras.update(COUNTER_FLIGHT + 0.001);
  assert.deepEqual(flung, ['magicRabbit']);
  assert.equal(cast.where(rabbit.uid), null);
  assert.ok((cast.where(bystander.uid)?.x ?? 0) < -140);
  assert.ok((cast.where(second.uid)?.x ?? 0) < -110);
});

void test('leaving during contact or flight cancels the pending rabbit reaction, payout and hit sound', (t) => {
  for (const flying of [false, true]) {
    const scene = carnival(t);
    const { cast, extras, sounds, flung, lane } = scene;
    kick(scene);
    if (flying) release(scene);
    extras.update(0.04);
    cast.clear();
    extras.clear();
    extras.update(0.65);
    assert.equal(cast.counters.waiting.size, 0);
    assert.equal(lane.getChildByLabel('counter round'), null);
    assert.deepEqual(sounds, ['kill-shot']);
    assert.deepEqual(flung, []);
  }
});

void test('a compact left return keeps PERFECT clear of the projectile while points and the right grade stay visible', (t) => {
  letteringCanvas(t);
  const layer = new Litter().view;
  const popups = new Popups(layer);
  t.after(() => layer.destroy({ children: true }));
  const words = () =>
    layer.children.flatMap((child) =>
      child.visible && 'text' in child ? [child.text] : [],
    );
  const layout = fitLayout({
    width: 320,
    height: 568,
    dpr: 2,
    safe: { top: 0, bottom: 0, left: 0, right: 0 },
  });
  popups.award({ type: 'coins', x: -50, y: 0, n: 2 });
  popups.show('PERFECT', 115, 180, { grade: true });
  popups.show('GOOD', 211, 180, { grade: true });
  popups.update(1 / 60, layout, 'below', 0, true);
  assert.deepEqual(words(), ['+2 ●', 'GOOD']);
  popups.update(0.15, layout, 'below', 0, true);
  assert.deepEqual(words(), ['+2 ●', 'GOOD']);
  popups.update(1 / 60, layout, 'below');
  assert.deepEqual(words(), ['+2 ●', 'PERFECT', 'GOOD']);
});
