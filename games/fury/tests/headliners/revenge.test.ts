import assert from 'node:assert/strict';
import test, { type TestContext } from 'node:test';
import { KNOCKOUT_CUES } from '../../src/content/finish';
import { STEP } from '../../src/sim/tuning';
import { wound } from '../../src/sim/combat/blast';
import { Acts } from '../../src/view/gear/acts';
import { curtainCall } from '../../src/view/headliners/exit';
import type { Show } from '../../src/view/show';
import { fitLayout } from '../../src/view/stage';
import { bossBout, firstExchange } from '../combat/late-cast';
import { closeToPin } from '../scenery/box-seat';
import { stepOnce } from '../support/fury-bot';
import { findPerformer, sparringRing } from './rehearsal';

function fit(width: number, height: number) {
  return fitLayout({
    width,
    height,
    safe: { top: 0, left: 0, right: 0, bottom: 0 },
    dpr: 2,
  });
}

function exit(t: TestContext, stop: number, win: boolean, charging = true) {
  const ring = sparringRing(t, 290);
  const { cast, lane, extras } = ring;
  const { s, host } = bossBout(stop, win ? 11 : 1);
  firstExchange(s, host);
  const other = s.enemies.find((e) => e.kind === 'boss' && e.uid !== host.uid);
  if (!other) throw new Error('No guest');
  if (charging) {
    for (
      let i = 0;
      i < 380 && (host.path.type !== 'lunge' || host.d >= 150);
      i++
    )
      stepOnce(s);
    assert.equal(host.path.type, 'lunge');
  } else {
    assert.equal(host.d, 250);
    assert.equal(host.y, 0);
  }
  cast.update(s, s.time, 0, 290);
  const body = cast.headliner(host.uid);
  const guest = cast.headliner(other.uid);
  if (!body || !guest) throw new Error('No pair');
  const pieces: string[] = [];
  const machinery = new Acts(lane);
  const closingAge = 0.21;
  const layout = fit(320, 568);
  const resize = (width: number, height: number) => {
    Object.assign(layout, fit(width, height));
    lane.scale.set(layout.zoom);
    lane.position.set(layout.cx, layout.ground);
    lane.rotation = 0.015;
  };
  resize(320, 568);
  const show = {
    ...ring,
    machinery,
    stage: { layout, closingAge, world: lane, scenery: {} },
    gore: { corpse: (_: unknown, way: string) => pieces.push(way) },
  } as unknown as Show;
  if (win) wound(s, other, other.hp, 'kick', 'perfect');
  wound(s, host, host.hp, charging ? 'kick' : 'return', 'perfect');
  const event = stepOnce(s).find(
    (e) => e.type === 'kill' && e.uid === host.uid,
  );
  if (!event || event.type !== 'kill') throw new Error('No boss impact');
  assert.equal(s.phase, win ? 'clear' : 'boss');
  curtainCall(show, event, s.time, win ? () => pieces.push('done') : undefined);
  t.after(() => machinery.clear());
  const tick = (k: number) =>
    extras.update(k * (win ? KNOCKOUT_CUES.breakup - closingAge : 0.155));
  return { body, guest, tick, pieces, extras, resize };
}

const slowFrame = (8 * STEP) / 0.155;

function breakup(ring: ReturnType<typeof exit>, win: boolean) {
  const { tick, body, guest, pieces } = ring;
  assert.deepEqual(pieces, []);
  tick(0.02);
  assert.equal(body.destroyed, true);
  assert.equal(guest.destroyed, false);
  assert.deepEqual(pieces, [
    'fling',
    'fling',
    'fling',
    'fling',
    'fling',
    'lens',
    ...(win ? ['done'] : []),
  ]);
}

void test('Frostbite hooks the tag and clips five nails in both the 15 Hz duet and the winning close-up', (t) => {
  for (const win of [false, true]) {
    const ring = exit(t, 39, win);
    const { body, guest, tick, resize } = ring;

    const tag = findPerformer(body, 'tag');
    const edge = findPerformer(body, 'blade');
    const foot = findPerformer(body, 'foot');
    assert.notEqual(Math.sign(foot.scale.x), Math.sign(edge.scale.x));
    const nails = body.getChildrenByLabel('pedicure', true);
    assert.equal(nails.length, 5);
    for (const [width, height, k] of [
      [320, 568, slowFrame],
      [568, 320, 0.65 - slowFrame],
    ] as const) {
      resize(width, height);
      tick(k);
      const hook = edge.toGlobal({ x: -92, y: 4 });
      const eyelet = tag.toGlobal({ x: 0, y: 0 });
      closeToPin(hook.x, eyelet.x);
      closeToPin(hook.y, eyelet.y);
      const skull = tag.toGlobal({ x: 0, y: 72 });
      assert.ok(skull.y > eyelet.y + 10);
      assert.ok(skull.x > 6 && skull.x < width - 6);
      assert.ok(hook.x > 6 && hook.x < width - 6);
      assert.ok(hook.y > 12 && hook.y < height - 18);
      assert.ok(Math.abs(Math.sin(edge.rotation)) > 0.75);
      assert.equal(nails.filter((n) => n.visible).length, 5);
    }
    assert.equal(guest.getChildrenByLabel('pedicure', true).length, 0);

    tick(0.34);
    breakup(ring, win);
  }
});

void test('the flaming fossil catches the Widow’s mitt and rides it through the recoil in both exits', (t) => {
  for (const win of [false, true]) {
    const ring = exit(t, 44, win);
    const { body, tick, resize } = ring;

    const mitt = findPerformer(body, 'mitt');
    const bite = findPerformer(body, 'barbecue bite');
    const fork = findPerformer(body, 'fossil fork');
    const skull = findPerformer(body, 'flaming skull');
    tick(0.24);
    assert.ok(skull.rotation - fork.rotation > 0.7);
    for (const [width, height, k] of [
      [320, 568, slowFrame - 0.24],
      [568, 320, 0.71 - slowFrame],
    ] as const) {
      resize(width, height);
      tick(k);
      const palm = mitt.toGlobal({ x: -115, y: 28 });
      const fang = bite.toGlobal(bite.pivot);
      closeToPin(fang.x, palm.x);
      closeToPin(fang.y, palm.y);
      assert.ok(fang.x > 12 && fang.x < width - 12);
      assert.ok(fang.y > 12 && fang.y < height - 12);
      assert.ok(skull.rotation - fork.rotation < 0.2);
      assert.ok(
        body.getChildrenByLabel('hot grease', true).some((m) => m.visible),
      );
    }

    tick(0.28);
    breakup(ring, win);
    assert.equal(fork.destroyed, true);
  }
});

void test('a perched Frostbite cuts inward on a missed frame and takes the nails with him on reset', (t) => {
  const { body, extras, tick, pieces } = exit(t, 39, false, false);
  const tag = findPerformer(body, 'tag');
  const blade = findPerformer(body, 'blade');
  const foot = findPerformer(body, 'foot');
  assert.equal(Math.sign(foot.scale.x), Math.sign(blade.scale.x));
  tick(0.58);
  const hook = blade.toGlobal({ x: -92, y: 4 });
  const eyelet = tag.toGlobal({ x: 0, y: 0 });
  closeToPin(hook.x, eyelet.x);
  closeToPin(hook.y, eyelet.y);
  assert.ok(Math.abs(hook.x - 160) > 42);
  const clipping = findPerformer(body, 'pedicure');
  extras.clear();
  tick(1);
  assert.equal(clipping.destroyed, true);
  assert.deepEqual(pieces, []);
});

void test('the winning Postmaster wears the proposal then gets a last look at the pony before breakup', (t) => {
  const { body, tick, pieces, resize } = exit(t, 99, true);
  const cap = findPerformer(body, 'cap');
  const letter = findPerformer(body, 'letter');
  const face = () => letter.toLocal({ x: -42, y: -29 }, cap);
  tick(0.42);
  assert.equal(letter.visible, true);
  assert.ok(Math.abs(face().y) < 40);
  resize(568, 320);
  tick(0.42);
  assert.ok(face().y < -45);
  assert.equal(letter.visible, true);
  assert.equal(body.destroyed, false);
  tick(0.17);
  assert.equal(body.destroyed, true);
  assert.deepEqual(pieces, [
    'fling',
    'fling',
    'fling',
    'fling',
    'lens',
    'done',
  ]);
});
