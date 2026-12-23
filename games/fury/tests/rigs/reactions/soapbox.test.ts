import assert from 'node:assert/strict';
import test from 'node:test';
import {
  channelAt,
  compileRig,
  createPose,
  IDENTITY_AFFINE,
  playClip,
  sample,
  slotAt,
  solveSocket,
  solveWorld,
  type BoneChannel,
  type Track,
} from '../../../../../packages/rig/src/index';
import {
  playerRig,
  type PlayerPlan,
} from '../../../src/rigs/players/repertory';
import { SOAPBOX } from '../../../src/rigs/soapbox/company';

function visitor(plan: PlayerPlan) {
  const result = compileRig(
    playerRig(plan),
    new Set(['0', '1', '2', '3', '4', '5']),
  );
  if (!result.ok) assert.fail(JSON.stringify(result.error));
  const rig = result.value;
  const pose = createPose(rig);
  const tracks: Track[] = [];
  const cycle = playClip(tracks, 0, 'run', { loop: true });
  const close = playClip(tracks, 1, 'near');
  close.additive = true;
  const toss = plan.reaction ? playClip(tracks, 2, 'reaction') : null;
  if (toss) toss.additive = true;
  const pin = new Float64Array(6);
  const crown = new Float64Array(6);
  function at(run: number, near: number) {
    cycle.time = run;
    close.time = near;
    if (toss) toss.time = near;
    sample(rig, tracks, 0, pose);
    solveWorld(rig, pose, IDENTITY_AFFINE);
    solveSocket(rig, pose, 'flank', pin);
    if (plan.crown) solveSocket(rig, pose, 'crown', crown);
  }
  function value(bone: string, channel: BoneChannel) {
    return pose.local[channelAt(rig, bone, channel)] ?? 0;
  }
  function on(bone: string) {
    return (pose.attachment[slotAt(rig, bone)] ?? -1) >= 0;
  }
  function point(bone: string, x = 0, y = 0) {
    const i = rig.boneIndex.get(bone);
    if (i === undefined) assert.fail('Missing bone ' + bone);
    const [a = 0, b = 0, c = 0, d = 0, tx = 0, ty = 0] = pose.world.subarray(
      i * 6,
      i * 6 + 6,
    );
    return { x: tx + a * x + c * y, y: ty + b * x + d * y };
  }
  return { at, value, on, point, pose, pin, crown, rig };
}

void test('all six visitors close their loops cleanly and keep the strike on the leading side through a 30 Hz charge', () => {
  assert.deepEqual(Object.keys(SOAPBOX), [
    'moderator',
    'podfather',
    'downsizer',
    'hoax',
    'duty',
    'truther',
  ]);
  for (const plan of Object.values(SOAPBOX)) {
    const { at, pose, pin } = visitor(plan);
    assert.equal(plan.facing, -1);
    for (const near of [0, 0.5, 1]) {
      at(0, near);
      const first = pose.world.slice();
      at(0.999999, near);
      for (const [i, v] of first.entries())
        assert.ok(
          Math.abs(v - (pose.world[i] ?? 0)) < 0.01,
          plan.id + ' loop ' + i,
        );
    }
    for (let frame = 0; frame <= 30; frame++) {
      const t = frame / 30;
      at(t * 2.6, t * t * (3 - 2 * t));
      const [, , , , x = 0, y = 0] = pin;
      assert.ok(x < -10 && x > -56, plan.id + ' flank ' + x);
      assert.ok(Math.abs(y) < 33, plan.id + ' height ' + y);
    }
  }
});

void test('the moderator keeps one hat above the band and his glove inside the sleeve throughout the objection', () => {
  const { at, point, pose, rig } = visitor(SOAPBOX.moderator);
  const depth = (bone: string) => pose.order.indexOf(slotAt(rig, bone));
  for (let i = 0; i < 42; i++) {
    for (const near of [0, 0.2, 0.42, 0.6, 0.8, 1]) {
      at(i / 42, near);
      const felt = point('felt');
      const band = point('fedora', -5.75, -35);
      assert.ok(Math.hypot(felt.x - band.x, felt.y - band.y) < 0.01);
      assert.ok(depth('fedora') < depth('felt'));
      const hand = point('correction');
      const body = point('belly');
      assert.ok(Math.hypot(hand.x - body.x, hand.y - body.y) < 31);
      assert.ok(depth('correction') < depth('belly'));
      if (near === 0) {
        const grip = point('belly', 21, 8);
        const handle = point('banhammer');
        assert.ok(Math.hypot(grip.x - handle.x, grip.y - handle.y) < 5.5);
      }
    }
  }
});

void test('the moderator dips his brim then dents it with the hammer on the first airborne swing', () => {
  const { at, value, point, pose, rig } = visitor(SOAPBOX.moderator);
  at(0.43, 0);
  const start = value('fedora', 'rotate');
  at(0.43, 0.87);
  assert.ok(value('fedora', 'rotate') < start - 0.25);
  at(0.2, 1);
  const windup = point('banhammer', -9, -23);
  const age = 2 / 30;
  at(0.2 + age * (3.1 - 2.64 * age), 1);
  const tap = point('banhammer', -9, -23);
  assert.ok(windup.x - tap.x > 17);
  assert.ok(
    pose.order.indexOf(slotAt(rig, 'banhammer')) <
      pose.order.indexOf(slotAt(rig, 'fedora')),
  );
  const hat = point('fedora', 2, -29);
  assert.ok(Math.hypot(tap.x - hat.x, tap.y - hat.y) < 12);
  at(0.47, 1);
  assert.equal(value('fedora', 'scaleY'), 0.86);
  at(0.64, 1);
  assert.ok(point('banhammer', -9, -23).x - tap.x > 17);
});

void test('the moderator interrupts with a raised finger clear of the brim and drops it on the hammer blow', () => {
  const { at, point, value } = visitor(SOAPBOX.moderator);
  at(0.2, 0);
  const lap = point('correction', 0, -27);
  const low = point('felt', 0, -25);
  at(0.2, 0.57);
  const up = point('correction', 0, -27);
  assert.ok(up.y < lap.y - 24);
  assert.ok(point('felt', 0, -25).y < low.y - 15);
  assert.ok(up.x < point('fedora', -30, -15).x - 4);
  at(0.42, 1);
  assert.ok(point('correction', 0, -27).y > up.y + 25);
  assert.equal(value('felt', 'scaleY'), 0.5);
});

void test('three matching beards face in, trade the mic across both shoulders and duck in succession', () => {
  const { at, point, value, pose, rig } = visitor(SOAPBOX.podfather);
  at(0.33, 0);
  const heads = ['guest', 'shout', 'host'];
  const beards = heads.map((name) => pose.attachment[slotAt(rig, name)]);
  assert.equal(new Set(beards).size, 1);
  assert.ok(value('guest', 'scaleX') < 0 && value('host', 'scaleX') > 0);
  const guest = point('guest');
  const host = point('host');
  assert.ok(guest.x < point('shout').x - 23);
  assert.ok(host.x > point('shout').x + 23);
  at(0.33, 0.29);
  assert.ok(point('guest').y > guest.y + 4);
  assert.ok(point('host').y < host.y);
  at(0.33, 0.53);
  assert.ok(point('mic').x > point('shout').x + 8);
  assert.ok(point('host').y > host.y + 4);
  for (let frame = 0; frame <= 18; frame++) {
    at(frame / 11, frame / 18);
    assert.ok(point('host').x - point('guest').x > 44);
  }
});

void test('the podcaster loses his microphone over his cap and catches the stand at the bottom of one turn', () => {
  const { at, value, point } = visitor(SOAPBOX.podfather);
  at(0.3, 0.2);
  const hand = point('mic');
  const angle = value('mic', 'rotate');
  at(0.3, 0.6);
  assert.ok(point('mic').y < hand.y - 30);
  at(0.3, 0.9);
  assert.ok(Math.abs(point('mic').y - hand.y) < 12);
  assert.ok(value('mic', 'rotate') - angle > 5.5);
});

void test('the claw evicts the clerk and the scanner takes the same seat before kicking range', () => {
  const { at, value, point } = visitor(SOAPBOX.downsizer);
  at(0.25, 0);
  const seat = point('operator');
  assert.ok(seat.y < -18 && Math.abs(seat.x) < 10);
  assert.ok(point('scanner', 0, -21).y > seat.y + 24);
  for (let frame = 0; frame <= 18; frame++) {
    at(frame / 14, frame / 18);
    const worker = point('operator');
    const grip = point('shredder', -10, -32);
    assert.ok(Math.hypot(worker.x - grip.x, worker.y - grip.y) < 2);
  }
  at(0.25, 0.69);
  const lens = point('scanner', 0, -21);
  assert.ok(Math.hypot(lens.x - seat.x, lens.y - seat.y) < 16);
  assert.ok(point('operator').x > lens.x + 36);
  assert.ok(value('operator', 'rotate') + value('shredder', 'rotate') > 2.2);
});

void test('the robot feeds a pink slip through the suit then tears it loose into the air', () => {
  const { at, value, on, point } = visitor(SOAPBOX.downsizer);
  at(0.1, 0);
  assert.equal(on('notice'), false);
  at(0.45, 0);
  assert.equal(on('notice'), true);
  const start = point('notice');
  assert.ok(value('feed', 'scaleY') > 0.8);
  at(0.84, 0);
  assert.ok(point('notice').x > start.x + 28);
  assert.ok(point('notice').y < start.y - 15);
  at(0.98, 0);
  assert.equal(on('notice'), false);
});

void test('the helmet always has a head under it while the claw swaps the clerk for the scanner', () => {
  const { at, point, crown } = visitor(SOAPBOX.downsizer);
  for (let cycle = 0; cycle < 15; cycle++) {
    for (let i = 0; i <= 120; i++) {
      at(cycle / 15, i / 120);
      const [, , , , x = 0, y = 0] = crown;
      const clerk = point('operator', -10, -22);
      const scanner = point('scanner', 0, -33);
      const gap = Math.min(
        Math.hypot(clerk.x - x, clerk.y - y),
        Math.hypot(scanner.x - x, scanner.y - y),
      );
      assert.ok(gap <= 24, 'crown ' + gap + ' units from nearest head at ' + i);
    }
  }
});

void test('a polar bear cooks his ice from under his own arse and drops onto the last sliver', () => {
  const { at, value, point } = visitor(SOAPBOX.hoax);
  at(0.12, 0);
  const seat = point('bear');
  const fire = value('torch', 'rotate');
  at(0.12, 0.62);
  assert.ok(value('torch', 'rotate') < fire - 0.35);
  at(0.12, 1);
  assert.ok(value('ice', 'scaleY') < 0.5);
  assert.ok(point('bear').y > seat.y + 10);
});

void test('the wheeled podium chews through a whole receipt while its tyres turn in sync', () => {
  const { at, value, point } = visitor(SOAPBOX.duty);
  at(0, 0);
  const start = value('tyre', 'rotate');
  const jaw = value('mouth', 'scaleY');
  at(0.5, 0);
  assert.ok(value('tyre', 'rotate') < start - 3);
  assert.ok(Math.abs(value('mouth', 'scaleY') - jaw) > 0.16);
  at(0.5, 0.32);
  const lip = point('receipt');
  at(0.5, 0.72);
  assert.ok(point('receipt').y < lip.y - 30);
});

void test('the tinfoil chicken lunges beak first and swings the placard over the foil', () => {
  const { at, point, value } = visitor(SOAPBOX.truther);
  at(0.3, 0.35);
  const x = point('beak').x;
  const tilt = value('placard', 'rotate');
  at(0.3, 0.75);
  assert.ok(point('beak').x < x - 11);
  assert.ok(value('placard', 'rotate') < tilt - 1);
});
