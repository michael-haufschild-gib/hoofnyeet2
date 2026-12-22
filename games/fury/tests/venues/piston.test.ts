import assert from 'node:assert/strict';
import test, { type TestContext } from 'node:test';
import type { FuryAction } from '../../src/sim/def';
import { bossAmmo } from '../../src/sim/content/realms';
import type { ActorId } from '../../src/sim/content/roster';
import { stageKnockout } from '../../src/view/players/knockout';
import { playButtons } from '../combat/entrants';
import { perfectBot } from '../support/fury-bot';
import { bossBout, loadBarrel } from '../combat/late-cast';
import { standsLayout } from '../controls/stand-fixture';
import { rehearseClimax } from '../convoy/press-stage';
import { findPerformer } from '../headliners/rehearsal';

type Collision = {
  first: number;
  replies?: readonly number[];
  weapons?: readonly [ActorId, ActorId];
};

function breakfast(
  t: TestContext,
  opening: Collision | 'live',
  stride: number,
  { level = 42, width = 320, height = 568, reduced = false } = {},
) {
  const { s, host } = bossBout(level - 1, 11);
  // Only the named weapon fixtures need both retained barrels at curtain-up.
  const collision = opening === 'live' ? undefined : opening;
  const weapons = collision?.weapons;
  if (weapons) {
    const peer = s.enemies[1];
    if (peer?.kind !== 'boss') assert.fail('Missing duet');
    assert.deepEqual([bossAmmo(host.actor), bossAmmo(peer.actor)], weapons);
    loadBarrel(host);
    loadBarrel(peer);
  }
  const start = s.step;
  const layout = standsLayout(width, height);
  const ring = rehearseClimax(t, s, layout.span);
  const { show, cast, lane, draw, dispatch } = ring;
  show.stage.layout = layout;
  show.stage.world.position.set(layout.cx, layout.ground);
  show.stage.world.scale.set(layout.zoom);
  cast.motion = reduced ? 'reduced' : 'full';
  const returns: number[] = [];
  const hurt: number[] = [];
  const inputs: Record<number, 'L' | 'R'> = {};
  const fired: [number, ActorId][] = [];
  if (collision) {
    if (!collision.replies)
      Object.assign(inputs, { 276: 'L', 316: 'R', 328: 'L' });
    inputs[collision.first] = host.side === 1 ? 'R' : 'L';
    for (const tick of collision.replies ?? [])
      inputs[tick] = host.side === 1 ? 'L' : 'R';
  }
  draw();
  function through(end: number) {
    for (let n = s.step - start + 1; n <= end; n++) {
      const side = inputs[n];
      const keys: FuryAction[] = side ? [side] : [];
      if (!collision) perfectBot(s, (key) => keys.push(key));
      const events = playButtons(s, ...keys);
      dispatch(events);
      for (const ev of events) {
        if (ev.type === 'shot') {
          const shot = s.enemies.find((e) => e.uid === ev.uid);
          if (!shot) assert.fail('Missing live round');
          fired.push([n, shot.actor]);
        }
        if (ev.type === 'hit' && ev.returned !== undefined)
          returns.push(ev.returned);
        if (ev.type === 'hurt') hurt.push(n * ev.side);
        if (ev.type === 'kill' && ev.kind === 'shot' && ev.grade === 'good')
          stageKnockout(show, ev, s);
      }
      if (n % stride === 0) draw();
    }
  }
  function bite(side = 1) {
    return lane
      .getChildrenByLabel('piston bite')
      .find((part) => part.visible && part.x * side > 0);
  }
  return { ...ring, host, inputs, fired, returns, hurt, through, bite, layout };
}

function toast(first: number): Collision {
  return { first, weapons: ['burntSoul', 'yolkEye'] };
}

void test('both live kitchen bills make the toaster and blender earn their shots after the physical opener', (t) => {
  for (const [level, release, reply, again, egg] of [
    [42, 346, 452, 571, 607],
    [162, 330, 432, 547, 582],
  ] as const) {
    const ring = breakfast(t, 'live', 4, { level });
    const side = ring.host.side;
    ring.through(200);
    assert.equal(ring.host.path.type, 'lunge');
    ring.through(reply + 20);
    assert.deepEqual(ring.returns, [3]);
    assert.deepEqual(ring.fired, [[release, 'burntSoul']]);
    assert.equal(ring.bite(side), undefined);
    ring.through(reply + 28);
    const jaw = ring.bite(side);
    if (!jaw) assert.fail('Missing toaster recoil on level ' + level);
    assert.equal(findPerformer(jaw, 'tongue').visible, true);
    assert.ok(jaw.scale.x * side < 0);
    ring.through(736);
    assert.deepEqual(ring.fired, [
      [release, 'burntSoul'],
      [again, 'burntSoul'],
      [egg, 'yolkEye'],
    ]);
    assert.deepEqual(ring.returns, [3, 5, 6]);
    for (const edge of [-1, 1]) {
      const bite = ring.bite(edge);
      if (!bite) assert.fail('Missing kitchen reaction on level ' + level);
      assert.equal(findPerformer(bite, 'tongue').visible, true);
      assert.ok(bite.getBounds().bottom < ring.layout.pads.L.y);
    }
    ring.through(784);
    assert.equal(ring.bite(), undefined);
    assert.equal(ring.bite(-1), undefined);
    assert.deepEqual(ring.hurt, []);
  }
});

void test('the six other physical bills show a piston on a real earned return only for the toaster', (t) => {
  for (const [level, shot, ammo, reply, uid] of [
    [47, 564, 'glassTear', 695, 3],
    [67, 547, 'burntSoul', 674, 5],
    [112, 560, 'cornEye', 684, 4],
    [152, 547, 'codSoap', 669, 3],
    [167, 575, 'glassTear', 700, 3],
    [187, 547, 'burntSoul', 674, 5],
  ] as const) {
    const phone = { level, width: 568, height: 320, reduced: true };
    const ring = breakfast(t, 'live', 8, phone);
    ring.through(200);
    assert.equal(ring.host.path.type, 'lunge');
    ring.through(reply + 16);
    assert.deepEqual(ring.fired, [[shot, ammo]]);
    assert.deepEqual(ring.returns, [uid]);
    assert.equal(ring.bite(), undefined);
    ring.through(reply + 40);
    assert.deepEqual(ring.hurt, []);
    assert.equal(ring.bite(-1), undefined);
    assert.equal(!!ring.bite(), ammo === 'burntSoul', 'Level ' + level);
  }
});

void test('two perfect toast returns one phone frame apart show teeth on the live piston and a limp tongue on the stopped one', (t) => {
  for (const stride of [4, 8]) {
    const armed = breakfast(t, toast(236), stride);
    const stopped = breakfast(t, toast(240), stride);
    for (const ring of [armed, stopped]) {
      ring.through(256);
      assert.deepEqual(ring.returns, [3]);
      assert.equal(ring.bite(), undefined);
      assert.equal(findPerformer(ring.lane, 'riposte').visible, true);
      ring.through(264);
    }
    assert.equal(armed.host.path.type, 'lunge');
    assert.equal(stopped.host.path.type, 'hold');
    for (const tick of [272, 280, 296, 312]) {
      armed.through(tick);
      stopped.through(tick);
      const hot = armed.bite();
      const cold = stopped.bite();
      if (!hot || !cold) assert.fail('Missing response at +' + tick);
      assert.equal(findPerformer(hot, 'tongue').visible, false);
      assert.equal(findPerformer(cold, 'tongue').visible, true);
      assert.ok(findPerformer(hot, 'upper teeth').rotation > -0.23);
      assert.ok(findPerformer(cold, 'upper teeth').rotation < -0.31);
      assert.ok(hot.y < cold.y - 10);
      const skull = findPerformer(stopped.lane, 'skull');
      assert.ok(cold.getBounds().top > skull.toGlobal({ x: 0, y: 0 }).y + 10);
      assert.ok(cold.getBounds().bottom < stopped.layout.pads.R.y);
    }
    for (const ring of [armed, stopped]) {
      ring.through(392);
      assert.deepEqual(ring.returns, [3, 4, 6]);
    }
    assert.deepEqual(armed.hurt, [385]);
    assert.deepEqual(stopped.hurt, []);
  }
});

void test('the kitchen teeth follow the lower rivet clear of both heels and the screen edge at full draw', (t) => {
  for (const [width, height, stride] of [
    [320, 568, 8],
    [568, 320, 4],
    [430, 235, 8],
  ] as const) {
    const phone = { width, height, reduced: true };
    const ring = breakfast(t, toast(236), stride, phone);
    const { layout, lane } = ring;
    for (let tick = 280; tick <= 344; tick += stride) {
      ring.through(tick);
      const hot = ring.bite();
      const piston = lane.getChildrenByLabel('meat press').find((j) => j.x > 0);
      if (!hot || !piston) assert.fail('Missing armed jaw at +' + tick);
      const pin = lane.toLocal({ x: 23, y: 81 }, piston);
      assert.ok(Math.hypot(pin.x - hot.x, pin.y - hot.y) < 0.01);
      assert.equal(findPerformer(hot, 'upper teeth').rotation, 0);
      const zone = hot.getBounds();
      assert.ok(zone.right <= width, 'hinge clipped at +' + tick);
      assert.ok(zone.left > layout.cx + 116 * layout.zoom);
      assert.ok(zone.width > 32);
      assert.ok(zone.bottom < layout.pads.L.y);
      assert.ok(hot.zIndex < ring.pony.view.zIndex);
    }
  }
});

void test('a follow-up YEET to the charging toaster disarms its piston while the blender stays stopped', (t) => {
  for (const stride of [4, 8]) {
    const phone = { width: 568, height: 320 };
    const ring = breakfast(t, toast(236), stride, phone);
    ring.inputs[352] = 'R';
    ring.through(344);
    assert.equal(ring.host.path.type, 'lunge');
    assert.equal(ring.bite()?.visible, true);
    const left = ring.bite(-1);
    if (!left) assert.fail('Missing the defeated left lunge');
    assert.equal(findPerformer(left, 'tongue').visible, true);
    assert.equal(ring.host.hp, 27);
    ring.through(360);
    assert.equal(ring.bite(), undefined);
    assert.equal(ring.host.hp, 25);
    ring.through(400);
    assert.deepEqual(ring.returns, [3, 4, 6]);
    assert.deepEqual(ring.hurt, []);
  }
});

void test('a broken slice never bites and a live returned one reaches the press only when the toast lands', (t) => {
  const real = breakfast(t, { first: 240, replies: [277] }, 4);
  real.inputs[435] = 'R';
  real.through(492);
  assert.deepEqual(real.fired, [[346, 'burntSoul']]);
  assert.deepEqual(real.returns, []);
  assert.deepEqual(real.hurt, []);
  assert.equal(real.lane.getChildrenByLabel('piston bite').length, 0);
  const broken = breakfast(t, toast(234), 4);
  broken.through(288);
  assert.equal(broken.host.path.type, 'lunge');
  assert.equal(broken.host.hp, 28);
  assert.deepEqual(broken.returns, [4]);
  assert.equal(broken.lane.getChildrenByLabel('piston bite').length, 0);

  const hot = breakfast(t, toast(239), 1);
  hot.through(262);
  assert.equal(hot.bite(), undefined);
  hot.through(264);
  const press = hot.bite();
  if (!press) assert.fail('Missing bite after the 24-tick return');
  assert.equal(findPerformer(press, 'tongue').visible, false);
  const tooth = findPerformer(press, 'upper teeth');
  hot.show.press.clear();
  assert.equal(tooth.destroyed, true);
  assert.equal(press.destroyed, true);
  assert.equal(hot.bite(), undefined);
});

void test('the level 162 loaded guns turn the same live bite and stopped tongue toward the pony from the left', (t) => {
  for (const first of [228, 232]) {
    const ring = breakfast(t, toast(first), 8, { level: 162 });
    ring.through(272);
    const bite = ring.bite(-1);
    if (!bite) assert.fail('Missing left piston');
    assert.equal(ring.bite(), undefined);
    assert.equal(ring.host.hp, 143);
    assert.equal(ring.host.path.type, first === 228 ? 'lunge' : 'hold');
    assert.equal(findPerformer(bite, 'tongue').visible, first === 232);
    assert.ok(bite.scale.x > 0);
    assert.ok(bite.getBounds().left >= 0);
  }
});

// Level, host counter, guest replies, sided hurt tick and optional weapon fixture.
// Postmaster and Claw still play the original collision on both live bills.
const RETURNS = [
  [47, 236, 276, 312, -380, ['waxSeal', 'glassTear']],
  [52, 235, 274, 309, 378, undefined],
  [67, 229, 267, 337, -404, ['chainPlug', 'burntSoul']],
  [112, 235, 274, 309, 378, ['toeTeeth', 'cornEye']],
  [152, 229, 267, 337, -404, ['friedSibling', 'codSoap']],
  [172, 235, 274, 309, 378, undefined],
  [187, 229, 267, 337, -404, ['chainPlug', 'burntSoul']],
] as const;

function checkReturn(
  t: TestContext,
  [level, first, one, two, , weapons]: (typeof RETURNS)[number],
  late: boolean,
  reduced: boolean,
) {
  const width = reduced ? 568 : 320;
  const height = reduced ? 320 : 568;
  const kick = first + Number(late);
  const ring = breakfast(
    t,
    { first: kick, replies: [one, two], weapons },
    reduced ? 8 : 4,
    { level, width, height, reduced },
  );
  const { side } = ring.host;
  ring.through(kick + 16);
  assert.equal(ring.bite(side), undefined);
  ring.through(272);
  const jaw = ring.bite(side);
  if (!jaw) assert.fail('Missing counter response at level ' + level);
  assert.equal(ring.host.path.type, late ? 'hold' : 'lunge');
  assert.equal(findPerformer(jaw, 'tongue').visible, late);
  const angle = findPerformer(jaw, 'upper teeth').rotation;
  assert.ok(late ? angle < -0.31 : angle > -0.23);
  assert.ok(jaw.scale.x * side < 0);
  const box = jaw.getBounds();
  assert.ok(box.width > 32 && box.left >= 0 && box.right <= width);
  assert.ok(box.bottom < ring.layout.pads.L.y);
  const inner = side === 1 ? box.left : box.right;
  assert.ok((inner - ring.layout.cx) * side > 116 * ring.layout.zoom);
  ring.through(416);
  assert.deepEqual(ring.returns, [3, 4, 5]);
  assert.equal(ring.bite(side), undefined);
  return ring.hurt;
}

void test('a one-tick shift of the first perfect return distinguishes a live rush from a stopped one in two billed and five staged collisions', (t) => {
  for (const entry of RETURNS) {
    for (const reduced of [false, true]) {
      assert.deepEqual(checkReturn(t, entry, false, reduced), [entry[4]]);
      assert.deepEqual(checkReturn(t, entry, true, reduced), []);
    }
  }
});

void test('a second HOOF stops the armed Commodore without leaving a bite on the rail', (t) => {
  const ring = breakfast(
    t,
    { first: 229, replies: [267, 337], weapons: ['chainPlug', 'burntSoul'] },
    8,
    { level: 67 },
  );
  ring.inputs[376] = 'L';
  ring.through(368);
  assert.equal(ring.host.path.type, 'lunge');
  assert.equal(ring.bite(-1)?.visible, true);
  ring.through(384);
  assert.equal(ring.host.path.type, 'hold');
  assert.equal(ring.bite(-1), undefined);
  ring.through(416);
  assert.deepEqual(ring.hurt, []);
});

void test('the staged Rites and Dove volley with a full beat between the windup and seal needs no extra jaws', (t) => {
  const ring = breakfast(
    t,
    { first: 264, replies: [], weapons: ['waxSeal', 'glassTear'] },
    4,
    { level: 167 },
  );
  ring.through(304);
  assert.deepEqual(ring.returns, [3]);
  assert.equal(ring.host.path.type, 'hold');
  assert.equal(ring.lane.getChildrenByLabel('piston bite').length, 0);
});
