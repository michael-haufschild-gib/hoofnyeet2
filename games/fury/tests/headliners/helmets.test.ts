import assert from 'node:assert/strict';
import test, { type TestContext } from 'node:test';
import { STEP } from '../../src/sim/tuning';
import { bossBout } from '../combat/late-cast';
import { stepOnce } from '../support/fury-bot';
import { sparringRing } from './rehearsal';

function matinee(t: TestContext, span: number) {
  const { s, host } = bossBout(27);
  const { lane, cast } = sparringRing(t, span);
  const guest = s.enemies.find((e) => e.kind === 'boss' && e !== host);
  if (!guest) assert.fail('Missing guest');
  const to = (tick: number) => {
    while (s.step < tick && s.phase === 'boss') {
      for (const e of stepOnce(s)) {
        if (e.type !== 'shot') continue;
        cast.fire(s, e.owner, e.uid);
        cast.enter(s, e.uid, span);
      }
      cast.update(s, s.time, STEP, span);
    }
    assert.equal(s.step, tick);
  };
  const hats = (side: number) =>
    lane.getChildrenByLabel('tin helmet').filter((hat) => hat.x * side > 0);
  return { s, host, guest, to, hats, cast, lane };
}

void test('the Postmaster loads one tin egg and releases the same helmet at the same height and size on both stages', (t) => {
  for (const span of [290, 580]) {
    const { host, to, hats, cast, lane } = matinee(t, span);
    to(120);
    assert.equal(hats(host.side).length, 0);
    to(139);
    const [rising] = hats(host.side);
    if (!rising) assert.fail('Missing cap during windup');
    const small = rising.scale.y;
    to(185);
    const round = cast.headliner(host.uid)?.getChildByLabel('loaded');
    const [cap] = hats(host.side);
    if (!cap || !round?.visible) assert.fail('Missing cap on the loaded egg');
    assert.equal(cap, rising);
    assert.ok(small > 0 && small < cap.scale.y);
    const before = [cap.x, cap.y, cap.scale.y];
    assert.equal(round.tint, 0xbfd8ff);
    to(186);
    const egg = lane.getChildByLabel('stampEgg');
    if (!egg) assert.fail('Missing live egg');
    assert.equal(round.visible, false);
    assert.equal(egg.tint, round.tint);
    assert.equal(hats(host.side).length, 1);
    assert.equal(hats(host.side)[0], cap);
    assert.ok(cap.zIndex > egg.zIndex);
    for (const [i, value] of [cap.x, cap.y, cap.scale.y].entries())
      assert.ok(Math.abs(value - (before[i] ?? 0)) < 0.001);
    to(196);
    assert.equal(cap.rotation, egg.rotation);
    assert.ok(Math.abs(cap.rotation) > 0.8);
  }
});

void test('the Claw winds up bare and the second prize keeps one helmet through its tumble', (t) => {
  const { guest, to, hats, cast, lane } = matinee(t, 290);
  to(224);
  assert.equal(
    cast.headliner(guest.uid)?.getChildByLabel('loaded')?.visible,
    true,
  );
  assert.equal(hats(guest.side).length, 0);
  to(225);
  const bare = lane.getChildByLabel('clawPod');
  if (!bare) assert.fail('Missing first prize');
  assert.equal(hats(guest.side).length, 0);
  to(263);
  const [cap] = hats(guest.side);
  if (!cap) assert.fail('Missing cap on the second prize');
  to(264);
  assert.equal(hats(guest.side).length, 1);
  assert.equal(hats(guest.side)[0], cap);
  const last = lane.getChildrenByLabel('clawPod').find((c) => c !== bare);
  if (!last) assert.fail('Missing second prize');
  assert.ok(cap.zIndex > last.zIndex);
  assert.ok(cap.zIndex < bare.zIndex);
  to(452);
  const loose = cast.tins.falling();
  assert.equal(loose.length, 2);
  assert.equal(loose[1], cap);
});

void test('the Postmaster’s next ordinary throw stays bare from windup through release', (t) => {
  const { s, host, to, hats, cast } = matinee(t, 290);
  to(597);
  const prop = cast.headliner(host.uid)?.getChildByLabel('loaded');
  assert.equal(prop?.visible, true);
  assert.equal(prop?.tint, 0xffffff);
  const prior = hats(host.side);
  to(598);
  const round = s.enemies.find(
    (e) => e.owner === host.uid && e.kind === 'shot',
  );
  assert.equal(round?.actor, 'stampEgg');
  assert.equal(round?.hard, undefined);
  assert.deepEqual(hats(host.side), prior);
});

void test('a loose front helmet sails behind Buttercup while live and upstage helmets stay on their planes', (t) => {
  const { s } = bossBout(27);
  const { cast, pony, lane } = sparringRing(t, 290);
  lane.sortableChildren = true;
  pony.update(s, s.time, STEP, 1);
  const eye = pony.eye;
  if (!eye) assert.fail('An unhurt pony needs an eye');
  const plate = {
    x: eye.x,
    y: eye.y,
    tall: 121,
    side: 1,
    lean: 0,
    alpha: 1,
    lane: 13,
  } as const;
  const tins = cast.tins;
  tins.hold(186, plate, 1);
  tins.hold(187, { ...plate, x: 220 }, 1);
  tins.hold(188, { ...plate, x: -220, lane: 0 }, 1);
  const [freed, live, far] = lane.getChildrenByLabel('tin helmet');
  if (!freed || !live || !far) assert.fail('Missing front or rear tin');
  assert.equal(freed.zIndex, 13.5);
  const prior = freed.rotation;
  const worn = new Set([187]);
  tins.update(worn, 0);
  lane.sortChildren();
  assert.deepEqual([freed.x, freed.y], [eye.x, eye.y]);
  assert.ok(lane.getChildIndex(freed) < lane.getChildIndex(pony.view));
  assert.ok(lane.getChildIndex(live) > lane.getChildIndex(pony.view));
  assert.equal(far.zIndex, 0.5);
  tins.update(worn, 0.1);
  assert.notEqual(freed.rotation, prior);
  assert.ok(freed.y < eye.y);
  assert.equal(freed.alpha, 1);
  tins.update(worn, 0.81);
  assert.equal(freed.destroyed, true);
  assert.equal(far.destroyed, true);
  assert.equal(live.destroyed, false);
});
