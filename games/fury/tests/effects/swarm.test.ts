import assert from 'node:assert/strict';
import test from 'node:test';
import { fitLayout, particleInSight } from '../../src/view/stage';
import { Flies } from '../../src/view/gear/flies';

void test('the last fly keeps its wings and rejoins its orbit when a freshly scrubbed pony gets bloody again', (t) => {
  const swarm = new Flies();
  const { view } = swarm;
  t.after(() => view.destroy({ children: true, context: true }));
  swarm.update(0, 1, -7, -43);
  const fly = view.children[3];
  if (!fly) throw new Error('Missing fly');
  const context = fly.context;
  const wings = context.instructions[0];
  assert.equal(context.instructions.length, 2);
  assert.equal(view.children.length, 4);
  assert.equal(view.children[0]?.x, 30);
  swarm.update(0.5, 0.25, -12, -50);
  assert.deepEqual(
    view.children.map((c) => c.visible),
    [true, false, false, false],
  );
  swarm.update(1, 0, 0, 0);
  assert.equal(view.visible, false);
  swarm.update(2, 1, 10, 5);
  assert.deepEqual(
    view.children.map((c) => c.visible),
    [true, true, true, true],
  );
  assert.equal(view.children[3]?.context, context);
  assert.equal(context.instructions[0], wings);
  assert.equal(view.x, 10);
  assert.equal(view.children[0]?.x, Math.cos(4.6) * 30 + Math.sin(18) * 3);
});

void test('flying blood survives a full camera punch and returns as it falls', () => {
  const phone = fitLayout({
    width: 390,
    height: 844,
    dpr: 3,
    safe: { top: 0, left: 0, right: 0, bottom: 0 },
  });
  const sky = phone.ground / phone.zoom;
  assert.equal(particleInSight(phone, 0, -sky - 81, 30), false);
  assert.equal(particleInSight(phone, 0, -sky - 46, 30), true);
  for (const side of [-1, 1]) {
    const x = side * (phone.span + 32);
    assert.equal(particleInSight(phone, x, -100, 8), false);
    assert.equal(particleInSight(phone, x, -sky, 8), true);
    assert.equal(particleInSight(phone, x, -100, 40), true);
    assert.equal(particleInSight(phone, x + 115 * side, -100, 40), false);
  }
});
