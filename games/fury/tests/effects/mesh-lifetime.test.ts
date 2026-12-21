import assert from 'node:assert/strict';
import test, { before } from 'node:test';
import { bookRoadshow } from '../../src/view/players/booking';
import { createFury } from '../../src/sim/sim';
import { FuryArt } from '../../src/view/art';
import { CastView } from '../../src/view/cast';
import type { CastMember } from '../../src/view/players/member';
import { marchingSheep } from '../combat/entrants';
import { Litter } from '../../src/view/arena/litter';
import { CombatInk } from '../../src/view/fx/combat-ink';
import { fitLayout } from '../../src/view/stage';
import type { flameMesh } from '../../src/view/fx/flame-mesh';
import { Plasma } from '../../src/view/fx/plasma';
import { Torches } from '../../src/view/gear/torches';
import { shaderCanvas } from '../support/shader-canvas';

before(() => bookRoadshow());

void test('destroying one plasma bolt frees its buffers and shader while another can draw with the shared program', (t) => {
  shaderCanvas(t);
  const spent = new Plasma();
  const other = new Plasma();
  const buffers = [...spent.view.geometry.buffers];
  const program = spent.view.shader?.glProgram;
  const released: string[] = [];
  spent.view.shader?.once('destroy', () => released.push('spent'));
  other.view.shader?.once('destroy', () => released.push('other'));
  spent.view.destroy();
  assert.deepEqual(released, ['spent']);
  assert.deepEqual(
    buffers.map((b) => b.destroyed),
    [true, true, true],
  );
  other.draw({ x: 10, y: 50 }, { x: 75, y: 22 }, 66, 1, 1, 0, 1);
  assert.equal(other.view.visible, true);
  assert.equal(other.view.shader?.glProgram, program);
  other.view.destroy();
  assert.deepEqual(released, ['spent', 'other']);
});

function isTorch(
  child: Litter['view']['children'][number],
): child is ReturnType<typeof flameMesh> {
  return (
    child.label === 'rocket-flame-shader' &&
    'geometry' in child &&
    'shader' in child
  );
}

void test('torches retire one flame at a time and release the last shader and shared buffers with their layer', (t) => {
  shaderCanvas(t);
  const layer = new Litter().view;
  const torches = new Torches(layer);
  torches.hold(5, -50, -40, 30, 1);
  torches.hold(9, 50, -40, 25, 2);
  const [left, right] = layer.children.filter(isTorch);
  if (!left || !right) throw new Error('Both attackers need a flame');
  assert.equal(left.geometry, right.geometry);
  const released: string[] = [];
  const buffers = [...right.geometry.buffers];
  left.shader?.once('destroy', () => released.push('left'));
  right.shader?.once('destroy', () => released.push('right'));
  torches.update(3, new Set([9]));
  assert.deepEqual(released, ['left']);
  assert.deepEqual(
    buffers.map((b) => b.destroyed),
    [false, false, false],
  );
  assert.equal(right.destroyed, false);
  layer.destroy({ children: true });
  assert.deepEqual(released, ['left', 'right']);
  assert.equal(right.destroyed, true);
  assert.deepEqual(
    buffers.map((b) => b.destroyed),
    [true, true, true],
  );
});

void test('actor shadows share one floor shape through exits and travel and release it with that floor alone', (t) => {
  shaderCanvas(t);
  const art = new FuryArt();
  t.after(() => art.dispose());
  function stage() {
    const actors = new Litter().view;
    const floor = new Litter().view;
    const cast = new CastView(actors, floor, art);
    const s = createFury({ seed: 23 });
    const enter = (side: -1 | 1) => {
      const e = marchingSheep(s, 0.2, side);
      cast.enter(s, e.uid, 340);
      const shadow = floor.getChildAt<CastMember['shadow']>(
        floor.children.length - 1,
      );
      return { shadow, uid: e.uid };
    };
    t.after(() => {
      cast.clear();
      actors.destroy({ children: true });
      floor.destroy({ children: true });
    });
    return { floor, cast, enter };
  }
  const { floor, cast, enter } = stage();
  const left = enter(-1);
  const right = enter(1).shadow;
  const { context } = right;
  const other = stage().enter(-1).shadow;
  assert.notEqual(left.shadow, right);
  assert.equal(left.shadow.context, context);
  assert.notEqual(other.context, context);
  assert.ok(left.shadow.x < 0 && right.x > 0);
  assert.deepEqual([context.bounds.width, context.bounds.height], [80, 18]);
  cast.take(left.uid);
  assert.equal(left.shadow.destroyed, true);
  assert.equal(context.destroyed, false);
  context.unload();
  cast.clear();
  assert.equal(right.destroyed, true);
  assert.equal(enter(1).shadow.context, context);
  assert.equal(context.instructions.length, 1);
  cast.clear();
  floor.destroy({ children: true });
  assert.equal(context.destroyed, true);
  assert.equal(other.context.destroyed, false);
});

void test('a sprung prize on the same ticket drops its live flame and helmet while the prize stays in flight', (t) => {
  shaderCanvas(t);
  const art = new FuryArt();
  const actors = new Litter().view;
  const floor = new Litter().view;
  const cast = new CastView(actors, floor, art);
  const s = createFury({ seed: 23 });
  s.muts = ['volatile'];
  const foe = marchingSheep(s, 0.03, 1);
  foe.actor = 'springChicken';
  foe.kind = 'spring';
  foe.hard = true;
  cast.update(s, 0, 0.01, 340);
  const flame = actors.children.find(isTorch);
  if (!flame) throw new Error('Missing flame on the chicken');
  assert.equal(actors.children.length, 3);
  foe.actor = 'bareEgg';
  foe.kind = 'pinata';
  foe.hard = false;
  cast.update(s, 0.01, 0.01, 340);
  const afterFlip = [flame.destroyed, actors.children.length];
  for (let i = 1; i <= 12; i++) cast.update(s, i / 12, 1 / 12, 340);
  assert.deepEqual(
    [afterFlip, actors.children.map((c) => c.label)],
    [[true, 2], ['bareEgg']],
  );
  cast.clear();
  actors.destroy({ children: true });
  floor.destroy({ children: true });
  art.dispose();
});

function screen(width: number, height: number) {
  return fitLayout({
    width,
    height,
    dpr: 2,
    safe: { top: 0, right: 0, bottom: 0, left: 0 },
  });
}

function slots(ink: CombatInk) {
  const group: unknown = ink.view.shader?.resources.ink;
  if (!group || typeof group !== 'object' || !('uniforms' in group))
    assert.fail('Missing strike uniforms');
  const pair = group.uniforms;
  if (
    !pair ||
    typeof pair !== 'object' ||
    !('uLeft' in pair) ||
    !('uRight' in pair)
  )
    assert.fail('Missing ring slots');
  const { uLeft, uRight } = pair;
  if (!(uLeft instanceof Float32Array) || !(uRight instanceof Float32Array))
    assert.fail('Missing ring vectors');
  return { uLeft, uRight };
}

void test('a third hit reuses the oldest ring and the last fading stroke retires the panel', (t) => {
  shaderCanvas(t);
  const ink = new CombatInk();
  t.after(() => ink.dispose());
  const layout = screen(390, 844);
  const { uLeft, uRight } = slots(ink);
  ink.shock(0.125, 0.25, 1.5);
  ink.shock(0.75, 0.625, 1);
  ink.update(1 / 60, layout, false, 0);
  ink.shock(0.375, 0.5, 2);
  assert.deepEqual([...uLeft], [0.375, 0.5, 0, 2]);
  assert.equal(uRight[0], 0.75);
  assert.equal(uRight[1], 0.625);
  for (let i = 0; i < 15; i++) ink.update(1 / 60, layout, false, 0);
  assert.equal(ink.view.visible, true);
  ink.update(1 / 60, layout, false, 0);
  assert.equal(ink.view.visible, false);
  ink.impact(0.0005);
  ink.update(0, layout, false, 0);
  assert.equal(ink.view.visible, true);
  ink.update(1 / 60, layout, false, 0);
  assert.equal(ink.view.visible, false);
  ink.update(1 / 60, layout, false, 0.5);
  assert.equal(ink.view.visible, true);
});

void test('turning a phone crops only clear sky and keeps impact UVs on the full playfield', (t) => {
  shaderCanvas(t);
  const ink = new CombatInk();
  t.after(() => ink.dispose());
  const mesh = ink.view;
  const { uvs, positions } = mesh.geometry;
  let uploads = 0;
  mesh.geometry.getBuffer('aUV').on('update', () => {
    uploads++;
  });
  const portrait = screen(390, 844);
  for (const layout of [portrait, screen(844, 390), portrait]) {
    ink.update(1 / 60, layout, true, 1);
    const clear = Math.min(
      0.33 * layout.play,
      layout.lane - 0.18 * layout.height,
    );
    const top = mesh.y + mesh.scale.y * (positions[1] ?? 0);
    assert.ok(Math.abs(top - Math.floor(clear)) < 0.0001);
    assert.equal(positions[1], positions[3]);
    assert.equal(uvs[1], uvs[3]);
    assert.ok(Math.abs((uvs[1] ?? 0) * layout.play - top) < 0.0001);
    assert.equal(mesh.y + mesh.scale.y * (positions[5] ?? 0), layout.play);
    assert.equal(uvs[5], 1);
    ink.update(1 / 60, layout, true, 1);
  }
  assert.equal(uploads, 3);
});
