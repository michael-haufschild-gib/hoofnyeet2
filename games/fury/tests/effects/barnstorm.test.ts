import assert from 'node:assert/strict';
import test, { type TestContext } from 'node:test';
import { Litter } from '../../src/view/arena/litter';
import { FuryArt } from '../../src/view/art';
import { HolyCow } from '../../src/view/encores/bovine';
import { Motherclucker } from '../../src/view/encores/cluck';
import type { Encore } from '../../src/view/encores/duet';
import { Gavelanche } from '../../src/view/encores/gavel';
import { laneDepth, laneRise } from '../../src/view/players/runway';

type Layer = Litter['view'];

function stage(
  t: TestContext,
  Act: new (layer: Layer, art: FuryArt) => Encore,
) {
  const decor = new Litter().view;
  const art = new FuryArt();
  const act = new Act(decor, art);
  assert.equal(act.view.visible, false);
  assert.equal(decor.children.length, 1);
  const [left, right] = act.view.children;
  if (!left || !right) throw new Error('One performer needed in each lane');
  assert.deepEqual([left.scale.x, right.scale.x], [-1, 1]);
  act.view.visible = true;
  t.after(() => {
    decor.destroy({ children: true, context: true });
    art.dispose();
  });
  return { act, left, right };
}

function part(layer: Layer, label: string) {
  const joint = layer.getChildByLabel(label, true);
  if (!joint) throw new Error('Missing ' + label);
  return joint;
}

function point(layer: Layer, label: string) {
  const { x, y } = part(layer, label).getGlobalPosition();
  return [Math.round(x) || 0, Math.round(y) || 0];
}

void test('two udders spray onto the same bank as the actor and one thumb fires only its own bolt', (t) => {
  const { act, left, right } = stage(t, HolyCow);
  for (const span of [290, 418, 710]) {
    act.pose(0.51, 310, span, 0, 0);
    const bend = laneDepth(span, 310);
    const x = Math.round(310 - bend);
    const y = Math.round(-42 - laneRise(bend));
    assert.deepEqual(point(left, 'milk splash'), [-x, y]);
    assert.deepEqual(point(right, 'milk splash'), [x, y]);
    const back = part(left, 'upstroke').rotation;
    const belly = part(right, 'udder').scale.x;
    act.pose(0.51, 310, span, 0, 1);
    assert.equal(part(left, 'upstroke').rotation, back);
    assert.ok(part(right, 'udder').scale.x > belly);
    assert.ok(part(right, 'upstroke').rotation !== back);
    const bolt = part(right, 'live wire');
    const tip = bolt.toGlobal({
      x: (-0.22 * bolt.width) / bolt.scale.x,
      y: (0.92 * bolt.height) / bolt.scale.y,
    });
    assert.deepEqual([Math.round(tip.x), Math.round(tip.y)], [x, y]);
  }
});

void test('Holy Cow launches the whey from the milk impact and lodges it in the trumpet on the return', (t) => {
  const { act, right } = stage(t, HolyCow);
  act.pose(0.2, 111, 390, 0, 0);
  const cheese = part(right, 'holy cheese');
  assert.equal(cheese.visible, false);
  act.pose(0.48, 310, 390, 0, 0);
  assert.equal(cheese.visible, true);
  const takeoff = cheese.y;
  act.pose(0.69, 310, 390, 0, 0);
  assert.ok(cheese.y < takeoff - 42);
  act.pose(0.89, 180, 390, 0, 0);
  assert.deepEqual(point(right, 'holy cheese'), point(right, 'brass bell'));
});

void test('three hammer blows plant on the struck centre before each block breaks, even on a narrow bank', (t) => {
  const { act, left, right } = stage(t, Gavelanche);
  for (const span of [290, 390, 578]) {
    let previous = 90;
    for (const [at, reach] of [
      [0.23, 164],
      [0.55, 270],
      [0.805, 340],
    ] as const) {
      const impact = Math.ceil(150 * at);
      act.pose((impact - 1) / 150, previous, span, 0, 1);
      assert.equal(part(right, 'anvil').visible, true);
      assert.equal(part(right, 'splinters').visible, false);
      act.pose(impact / 150, reach, span, 0, 0);
      previous = reach;
      const bend = laneDepth(span, reach);
      const x = Math.round(reach - bend);
      const y = Math.round(-laneRise(bend)) || 0;
      const block = part(right, 'splinters');
      assert.equal(block.visible, true);
      assert.equal(part(right, 'anvil').visible, false);
      assert.deepEqual(point(right, 'splinters'), [x, y]);
      assert.deepEqual(point(left, 'gavel sole'), [-x, y - 11]);
      assert.deepEqual(point(right, 'gavel sole'), [x, y - 11]);
    }
  }
});

void test('the judge on the tapped side answers back before the final blow launches a shrieking wig', (t) => {
  const { act, left, right } = stage(t, Gavelanche);
  act.pose(0.405, 164, 290, 1, 0);
  assert.equal(part(left, 'objection').visible, true);
  assert.equal(part(right, 'objection').visible, false);
  assert.equal(part(right, 'fugitive').visible, false);
  act.pose(0.812, 340, 290, 0, 1);
  assert.equal(part(right, 'fugitive').visible, true);
  const y = part(right, 'fugitive').y;
  act.pose(0.915, 340, 290, 0, 0);
  assert.ok(part(right, 'fugitive').y < y - 52);
});

void test('Motherclucker punches both fronts before the hatchlings bite their way home', (t) => {
  const { act, left, right } = stage(t, Motherclucker);
  for (const span of [290, 397, 844]) {
    act.pose(0.44, 248, span, 0, 0);
    const bend = laneDepth(span, 248);
    const x = Math.round(248 - bend);
    const y = Math.round(-51 - laneRise(bend));
    assert.deepEqual(point(right, 'knuckles'), [x, y]);
    assert.deepEqual(point(left, 'knuckles'), [-x, y]);
    const grip = part(left, 'knuckles').rotation;
    act.pose(0.44, 248, span, 1, 0);
    assert.ok(Math.abs(part(left, 'knuckles').rotation - grip) > 0.1);
    assert.equal(part(right, 'knuckles').rotation, grip);
    const chick = part(right, 'firstborn');
    assert.ok(chick.scale.x < 0);
    act.pose(0.5, 255, span, 0, 0);
    assert.equal(chick.visible, true);
    assert.ok(chick.scale.x > 0);
    assert.equal(Math.round(chick.x), Math.round(255 - laneDepth(span, 255)));
    act.pose(0.91, 121, span, 0, 0);
    assert.equal(Math.round(chick.x), 121);
    assert.ok(Math.abs(chick.y - part(right, 'mother').y - 22) < 1);
    assert.equal(part(right, 'shriek').visible, true);
  }
});

void test('a hoof tap opens the right chick jaw independently while the left chick keeps running', (t) => {
  const { act, left, right } = stage(t, Motherclucker);
  act.pose(0.55, 239, 290, 0, 1);
  const lhs = part(left, 'firstborn');
  const rhs = part(right, 'firstborn');
  assert.equal(part(lhs, 'underbite').rotation, 0);
  assert.equal(part(rhs, 'underbite').rotation, 0.57);
  assert.equal(part(lhs, 'claw').rotation, part(rhs, 'claw').rotation);
  assert.equal(part(lhs, 'claw').rotation, -part(rhs, 'talon').rotation);
});

function poseLog(layer: Layer, out: number[]) {
  if (!layer.visible) return;
  out.push(
    layer.x,
    layer.y,
    layer.alpha,
    layer.rotation,
    layer.scale.x,
    layer.scale.y,
  );
  for (const child of layer.children) poseLog(child, out);
  return out;
}

void test('a frame hitch, pause or a fresh charge restores every visible joint from the current action tick', (t) => {
  for (const Act of [HolyCow, Gavelanche, Motherclucker]) {
    const { act } = stage(t, Act);
    const samples = [0.06, 0.19, 0.25, 0.64, 0.81, 0.95];
    const sample = (at: number) => {
      act.pose(at, 233, 290, 0.33, 0.75);
      return poseLog(act.view, []);
    };
    const expected = samples.map(sample);
    for (let i = 0; i < 156; i++) act.pose(i / 156, 325, 500, 1, 0);
    for (let i = samples.length - 1; i >= 0; i--) {
      const at = samples[i];
      if (at === undefined) throw new Error('Missing sample');
      assert.deepEqual(sample(at), expected[i]);
      assert.deepEqual(sample(at), expected[i]);
    }
  }
});
