import assert from 'node:assert/strict';
import test, { type TestContext } from 'node:test';
import { startRampage } from '../../../src/sim/combat/slay';
import { STEP } from '../../../src/sim/tuning';
import { headlinerRoom } from '../../../src/view/headliners/dais';
import type { PonyView } from '../../../src/view/pony-view';
import { bossBout } from '../../combat/late-cast';
import { standsLayout } from '../../controls/stand-fixture';
import { findPerformer, sparringRing } from '../../headliners/rehearsal';
import { playFury } from '../../support/fury-bot';

function circles(pony: PonyView) {
  const bounds = pony.view.getFastGlobalBounds(true);
  const filter = pony.view.filters?.[0];
  if (!filter) assert.fail('Missing Rampage fire');
  const group: unknown = filter.resources.passUniforms;
  if (!group || typeof group !== 'object' || !('uniforms' in group))
    assert.fail('Missing fire controls');
  const data = group.uniforms;
  if (!data || typeof data !== 'object') assert.fail('Missing uniforms');
  const read = (key: string) => {
    const values: unknown = Reflect.get(data, key);
    if (!(values instanceof Float32Array)) assert.fail('Missing ' + key);
    const [x, y, z, w] = values;
    if (
      x === undefined ||
      y === undefined ||
      z === undefined ||
      w === undefined
    )
      assert.fail('Incomplete controls for ' + key);
    return [x, y, z, w] as const;
  };
  const [x, y, radius, guard] = read('uVault');
  const [cx, cy] = read('uSight');
  const left = Math.max(0, bounds.minX) - filter.padding;
  const top = Math.max(0, bounds.minY) - filter.padding;
  return {
    x: x + left,
    y: y + top,
    radius,
    cx: cx + left,
    cy: cy + top,
    guard,
    fire: read('uReach'),
  };
}

function crossing(t: TestContext, motion: PonyView['motion']) {
  const { s, host } = bossBout(119, 2);
  s.tally.style = 30;
  const { cast, lane, pony } = sparringRing(t, 290);
  pony.view.isRenderGroup = true;
  pony.motion = cast.motion = motion;
  startRampage(s, 10);
  function draw(tick: number, layout: ReturnType<typeof standsLayout>) {
    const before = s.step;
    playFury(s, () => s.step >= tick);
    lane.position.set(layout.cx + 1.25, layout.ground - 1.5);
    lane.scale.set(layout.zoom);
    pony.update(s, s.time, (s.step - before) * STEP, layout.zoom);
    cast.update(s, s.time, 0, layout.span, headlinerRoom(layout));
    const body = cast.headliner(host.uid);
    if (!body) assert.fail('Missing Blue');
    assert.equal(body.zIndex, 3);
    return findPerformer(body, 'solar-disc');
  }
  return { host, pony, cast, draw };
}

void test('the Rampage fire parts around both eyes and the grin on Blue’s crossing while keeping Buttercup’s eye in front after rotation', (t) => {
  const wide = standsLayout(568, 320);
  const tall = standsLayout(320, 568);
  const low = standsLayout(854, 248);
  for (const motion of ['reduced', 'full'] as const) {
    const { host, pony, draw } = crossing(t, motion);
    for (const layout of [low, wide, tall, low]) {
      const disc = draw(444, layout);
      assert.equal(host.path.type, 'arc');
      const cut = circles(pony);
      const at = disc.getGlobalPosition();
      assert.ok(Math.hypot(cut.x - at.x, cut.y - at.y) < 0.01);
      const gaze = findPerformer(pony.view, 'eye').getGlobalPosition();
      assert.ok(Math.hypot(cut.cx - gaze.x, cut.cy - gaze.y) < 0.01);
      assert.ok(cut.guard >= 15 * layout.zoom);
      for (const x of [-0.085, 0.085, 0]) {
        const pin = disc.toGlobal({ x, y: x ? -0.035 : 0.15 });
        assert.ok(Math.hypot(pin.x - cut.x, pin.y - cut.y) < cut.radius - 1);
        assert.ok(Math.hypot(pin.x - cut.cx, pin.y - cut.cy) > cut.guard);
      }
      assert.ok(cut.fire[0] >= layout.zoom * 58 - 0.01);
    }
    draw(485, wide);
    assert.equal(host.path.type, 'hold');
    assert.equal(circles(pony).radius, 0);
  }
});

void test('an entrance and a departing Blue leave no gap in the fire even if the crossing ends between draws', (t) => {
  const { cast, draw, pony } = crossing(t, 'full');
  const wide = standsLayout(568, 320);
  draw(70, wide);
  assert.equal(circles(pony).radius, 0);
  draw(444, wide);
  const before = circles(pony);
  assert.ok(before.radius > 24);
  cast.clear();
  const after = circles(pony);
  assert.equal(after.radius, 0);
  assert.deepEqual(after.fire, before.fire);
});
