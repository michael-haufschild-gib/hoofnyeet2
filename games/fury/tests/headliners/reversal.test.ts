import assert from 'node:assert/strict';
import test, { type TestContext } from 'node:test';
import { applyFury } from '../../src/sim/def';
import { STEP } from '../../src/sim/tuning';
import type { Side } from '../../src/sim/types/types';
import { Litter } from '../../src/view/arena/litter';
import { CastView } from '../../src/view/cast';
import { Acts } from '../../src/view/gear/acts';
import { curtainCall } from '../../src/view/headliners/exit';
import type { Show } from '../../src/view/show';
import { bossBout } from '../combat/late-cast';
import { perfectBot, stepOnce } from '../support/fury-bot';
import { theatre } from '../support/theatre';

function named(layer: Litter['view'], label: string) {
  const part = layer.getChildByLabel(label, true);
  if (!part) throw new Error('Missing ' + label);
  return part;
}

async function supper(
  t: TestContext,
  art: ReturnType<typeof theatre>,
  seed = 1,
  span = 290,
) {
  const { s, host } = bossBout(0, seed, 1984);
  await art.prepareCommon();
  await art.prepareStop(s.route, 0);
  const actors = new Litter().view;
  const floor = new Litter().view;
  const decor = new Litter().view;
  const fx = new Litter().view;
  const cast = new CastView(actors, floor, art);
  const extras = new Acts(fx);
  const metal: Side[] = [];
  const sounds: string[] = [];
  const layout = { span };
  const show = {
    cast,
    extras,
    art,
    cues: { play: (cue: string) => sounds.push(cue) },
    stage: { layout, decor, fx, scenery: { live: null } },
    gore: {
      corpse: (_: unknown, exit: string, side: Side) => {
        assert.equal(exit, 'fling');
        metal.push(side);
      },
    },
  } as unknown as Show;
  t.after(() => {
    extras.clear();
    cast.clear();
    for (const layer of [fx, decor, actors, floor])
      layer.destroy({ children: true, context: true });
  });
  let age = 0;
  const at = (time: number) => {
    extras.update(time - age);
    age = time;
  };
  for (let tick = 0; tick < 1550; tick++) {
    cast.update(s, s.time, STEP, span);
    const events = stepOnce(s);
    const ev = events.find(
      (event) => event.type === 'kill' && event.uid === host.uid,
    );
    if (ev?.type === 'kill') {
      const body = named(actors, 'baler');
      const mill = named(body, 'mill');
      const tooth = named(mill, 'grinder');
      const before = tooth.y;
      curtainCall(show, ev, s.time);
      const link = named(fx, 'runaway sausage');
      const casing = named(link, 'casing');
      const feet = link.getChildrenByLabel('runner');
      return {
        body,
        mill,
        tooth,
        before,
        casing,
        feet,
        link,
        at,
        extras,
        fx,
        decor,
        layout,
        sounds,
        metal,
        side: ev.side,
      };
    }
    perfectBot(s, (a) => applyFury(s, a));
  }
  throw new Error('Combine still standing');
}

void test('the Combine reverses its last forward tooth and holds the rear knot in its moving rollers on either side', async (t) => {
  const art = theatre(t);
  const sides: Side[] = [];
  for (const [seed, span] of [
    [1, 290],
    [11, 508],
  ] as const) {
    const { body, mill, tooth, before, casing, feet, at, fx, metal, side } =
      await supper(t, art, seed, span);
    sides.push(side);
    assert.equal(tooth.y, before);
    at(0.001);
    assert.ok(tooth.y < before);
    assert.equal(feet.filter((f) => f.visible).length, 0);
    for (const p of [0.065, 0.123, 0.21, 0.41]) {
      fx.rotation = p * 0.03;
      fx.position.set(201, 320);
      fx.scale.set(0.51 + 2 * p);
      at(p);
      const pin = mill.toGlobal({ x: -71, y: 5 });
      const end = casing.toGlobal({ x: -62, y: 0 });
      assert.ok(Math.hypot(pin.x - end.x, pin.y - end.y) < 0.0001);
    }
    assert.ok(named(casing, 'escapee').scale.x > 0.29);
    assert.ok(named(casing, 'accomplice').scale.x < -0.22);
    assert.equal(metal.length, 0);
    at(0.44);
    assert.deepEqual(metal, Array(7).fill(side));
    assert.equal(body.destroyed, true);
    assert.equal(mill.destroyed, true);
    assert.equal(casing.destroyed, false);
  }
  assert.deepEqual(sides, [-1, 1]);
});

void test('four disembodied legs converge on one falling link, buckle, lift and vault upstage after a phone rotation', async (t) => {
  const art = theatre(t);
  const { at, layout, feet, casing, metal, link, decor, fx, side, sounds } =
    await supper(t, art);
  at(0.51);
  assert.deepEqual(sounds, ['unminced']);
  assert.equal(feet.length, 4);
  assert.equal(feet.filter((f) => f.visible && f.x < -135).length, 2);
  assert.equal(feet.filter((f) => f.visible && f.x > 135).length, 2);
  at(0.801);
  assert.deepEqual(sounds, ['unminced', 'catch-link']);
  for (const foot of feet) assert.ok(Math.abs(foot.y - casing.y - 9) < 0.001);
  assert.equal(feet.filter((f) => Math.abs(f.x) < 45).length, 4);
  at(0.87);
  const down = casing.y;
  assert.ok(casing.scale.y < 0.6);
  at(1.06);
  assert.ok(down - casing.y > 21);
  assert.ok(casing.scale.y > 0.99);
  layout.span = 595;
  at(1.35);
  const rear = feet[0];
  if (!rear) throw new Error('No rear leg');
  const low = rear.rotation;
  assert.equal(named(decor, 'runaway sausage'), link);
  assert.equal(fx.children.length, 0);
  at(1.61);
  assert.ok(Math.abs(rear.rotation - low) > 0.15);
  at(1.91);
  assert.deepEqual(sounds, ['unminced', 'catch-link', 'leg-it']);
  assert.ok(casing.toGlobal({ x: 0, y: 0 }).x * side < -layout.span - 65);
  at(2);
  assert.equal(metal.length, 7);
  assert.equal(link.destroyed, true);
  assert.equal(rear.destroyed, true);
  assert.equal(decor.children.length, 0);
});

void test('a slow display that misses the release puts the same sausage on the same hooves as a 120 Hz display', async (t) => {
  const art = theatre(t);
  const slow = await supper(t, art);
  const fast = await supper(t, art);
  let tick = 1;
  for (const stop of [62, 86, 98, 132, 168, 184]) {
    while (tick <= stop) fast.at(tick++ / 120);
    slow.at(stop / 120);
    for (const label of ['casing', 'escapee', 'accomplice', 'runner']) {
      const pin = { x: 12, y: -19 };
      const a = named(fast.link, label).toGlobal(pin);
      const b = named(slow.link, label).toGlobal(pin);
      assert.ok(Math.hypot(a.x - b.x, a.y - b.y) < 0.0001);
    }
  }
  assert.equal(slow.metal.length, 7);
});

void test('the loose knot falls vertically outside the pony’s victory flip before the two sheep swing in', async (t) => {
  const art = theatre(t);
  for (const seed of [1, 11]) {
    const { casing, side, at } = await supper(t, art, seed);
    at(0.53);
    const meal = casing.toGlobal({ x: 0, y: 0 });
    const nose = named(casing, 'escapee').toGlobal({ x: 0, y: 0 });
    assert.ok(nose.y - meal.y > 52);
    assert.ok(Math.abs(nose.x - meal.x) < 17);
    assert.ok(nose.x * side > 110);
    at(0.78);
    assert.ok(Math.abs(casing.x) < 8);
  }
});

void test('a cut during the squeeze or the escape releases the mill, both faces and all four legs without a second burst', async (t) => {
  const art = theatre(t);
  for (const age of [0.17, 0.71, 1.59]) {
    const { extras, at, metal, fx, decor, casing, body, feet } = await supper(
      t,
      art,
    );
    at(age);
    const head = named(casing, 'escapee');
    const tail = named(casing, 'accomplice');
    extras.clear();
    extras.update(1);
    assert.equal(fx.children.length, 0);
    assert.equal(decor.children.length, 0);
    assert.equal(body.destroyed, true);
    assert.equal(head.destroyed, true);
    assert.equal(tail.destroyed, true);
    assert.equal(feet.filter((f) => f.destroyed).length, 4);
    assert.equal(metal.length, age < 0.43 ? 0 : 7);
  }
});
