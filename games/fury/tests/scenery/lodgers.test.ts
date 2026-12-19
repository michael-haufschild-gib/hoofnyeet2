import assert from 'node:assert/strict';
import test, { type TestContext } from 'node:test';
import { Rupture } from '../../src/view/shaders/rupture';
import { fitLayout } from '../../src/view/stage';
import { shaderCanvas } from '../support/shader-canvas';
import { theatre } from '../support/theatre';

function layout(width: number, height: number) {
  return fitLayout({
    width,
    height,
    safe: { top: 0, bottom: 0, left: 0, right: 0 },
    dpr: 2,
  });
}

async function visit(t: TestContext) {
  shaderCanvas(t);
  const tear = new Rupture();
  t.after(() => tear.dispose());
  const art = theatre(t, 416, 416);
  const rooms = await Promise.all(
    [0, 1, 2, 3].map((i) => art.load('/arcade/lodger-' + i + '.webp')),
  );
  const group: unknown = tear.filter.resources.passUniforms;
  if (!group || typeof group !== 'object' || !('uniforms' in group))
    assert.fail('missing detonation uniforms');
  const data = group.uniforms;
  if (
    !data ||
    typeof data !== 'object' ||
    !('uLook' in data) ||
    !('uProp' in data) ||
    !('uGuest' in data)
  )
    assert.fail('missing lodger poses');
  const { uLook, uProp, uGuest } = data;
  if (
    !(uLook instanceof Float32Array) ||
    !(uProp instanceof Float32Array) ||
    !(uGuest instanceof Float32Array)
  )
    assert.fail('missing lodger coordinates');
  function fire(i: number) {
    tear.fire(art, (i + 0.5) / 4, 0.52, 0.39);
    assert.equal(tear.filter.resources.uVisitor, rooms[i]?.source);
  }
  return { tear, fire, uLook, uProp, uGuest };
}

void test('each lodger blinks once after the jump and follows its own prop before the paper closes', async (t) => {
  const { tear, fire, uLook, uProp } = await visit(t);
  const phone = layout(320, 568);
  for (const [role, blink] of [0.48, 0.5, 0.52, 0.46].entries()) {
    fire(role);
    tear.update(0.33, phone);
    assert.deepEqual([...uLook], [role, 0, 0, 0]);
    tear.update(blink - 0.33, phone);
    assert.equal(uLook[1], 1);
    tear.update(0.7 - blink, phone);
    assert.equal(uLook[1], 0);
    const [x = 0, y = 0, a = 0, b = 0] = uProp;
    if (role === 0) {
      // Two soap bubbles land on the duck's eyes.
      assert.deepEqual(
        [x + 74, y + 119, a + 349, b + 161],
        [180, 105, 225, 91],
      );
    } else {
      assert.ok(Math.abs(Math.hypot(a, b) - 1) < 1e-6);
      assert.equal(Math.sign(uLook[2] ?? 0), role === 2 ? -1 : 1);
      if (role === 1) assert.ok(b > 0.8);
      if (role === 2) assert.ok(x < -50 && y < 0 && b < 0);
      if (role === 3) assert.ok(b > 0.18 && b < 0.45);
    }
    tear.update(0.795, phone);
    assert.equal(tear.filter.enabled, true);
    tear.update(0.01, phone);
    assert.equal(tear.filter.enabled, false);
  }
});

void test('a skipped shake and a resize put the lodger and its prop at the same pose as thirty small draws', async (t) => {
  const { tear, fire, uLook, uProp, uGuest } = await visit(t);
  const phone = layout(320, 568);
  const wide = layout(1280, 720);
  for (const role of [0, 1, 2, 3]) {
    fire(role);
    tear.update(0.625, wide);
    const pose = [...uLook, ...uProp, ...uGuest];
    fire(role);
    for (let i = 0; i < 30; i++) tear.update(1 / 48, phone);
    tear.update(0, wide);
    assert.deepEqual([...uLook, ...uProp, ...uGuest], pose);
    tear.update(0.875, wide);
    assert.equal(tear.filter.enabled, false);
  }
});

void test('a wide stage clears the pony and a narrow one keeps both edges of every startled pose in frame', async (t) => {
  const { tear, fire, uLook, uGuest } = await visit(t);
  for (const stage of [layout(320, 568), layout(768, 768), layout(1280, 720)]) {
    const half = stage.width / (2 * Math.min(stage.width, stage.height));
    for (const role of [0, 1, 2, 3]) {
      fire(role);
      tear.update(0.395, stage);
      const size = uGuest[0] ?? 0;
      const centre = uGuest[3] ?? 0;
      assert.ok(size > 0.7 && Math.abs(centre) + size * 0.5 < half);
      assert.ok(Math.abs(centre) > (half > 0.8 ? 0.35 : 0.11));
      tear.update(0.49, stage);
      assert.equal(uGuest[3], centre);
      assert.equal(Math.sign(uLook[2] ?? 0), -Math.sign(centre));
    }
  }
});
