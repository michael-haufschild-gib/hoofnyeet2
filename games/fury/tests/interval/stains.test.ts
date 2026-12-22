import assert from 'node:assert/strict';
import test from 'node:test';
import { Litter } from '../../src/view/arena/litter';
import type { Gore } from '../../src/view/gore';
import { CONTACT_LANE } from '../../src/view/pony/strike';
import { fitLayout } from '../../src/view/stage';
import { ponyRing } from '../rigs/pony-ring';
import { sprayFloor as floor } from '../offal/spray-floor';

type Stamp = Gore['stains']['view'];

void test('a fresh strip stays out of the scene until its first stamp and goes blank on wipe or restoration', async (t) => {
  const { gore, restore, counts } = await floor(t);
  const { view } = gore.stains;
  assert.equal(view.visible, false);
  gore.stain(-850, 10, 1, 0.4);
  assert.equal(view.visible, false);
  gore.stains.flush();
  assert.equal(view.visible, true);
  gore.slide(24);
  restore();
  assert.deepEqual([view.visible, view.x], [false, -924]);
  gore.stain(-849, 12, 2, 0.4);
  gore.stains.flush();
  assert.equal(view.visible, true);
  gore.wipe();
  assert.deepEqual([view.visible, view.x], [false, -900]);
  assert.deepEqual(counts(), [3, 6, 2]);
});

void test('only stained texels and their filter margin are drawn as turned stamps spread across the strip', async (t) => {
  const { gore, counts } = await floor(t);
  const strip = gore.stains;
  const { texture } = strip.view;
  const painted = () => [
    texture.frame.x,
    texture.frame.y,
    texture.frame.width,
    texture.frame.height,
  ];
  const stamp = (x: number, y: number, angle: number) => {
    const mark = strip.place(-850, 10, 1);
    if (!mark) throw new Error('Missing blood mark');
    mark.position.set(x, y);
    mark.setSize(40, 16);
    mark.rotation = angle;
    strip.flush();
  };
  stamp(55, 40, 0);
  assert.deepEqual(painted(), [33, 30, 44, 20]);
  assert.deepEqual(texture.trim, texture.frame);
  stamp(15.5, 20, Math.PI / 2);
  assert.deepEqual(painted(), [5, 0, 72, 50]);
  stamp(95, 93, 0);
  assert.deepEqual(painted(), [5, 0, 91, 96]);
  assert.deepEqual([texture.orig.width, texture.orig.height], [96, 96]);
  strip.wipe();
  stamp(47, 60, 0);
  assert.deepEqual(painted(), [25, 50, 44, 20]);
  assert.equal(strip.view.texture, texture);
  assert.deepEqual(counts(), [2, 0, 4]);
});

void test('overlapping blood stamps keep landing order, strip density and three rolls each in one draw', async (t) => {
  const { gore, batches, colors, counts, splat, stains } = await floor(t);
  const { view } = gore.stains;
  assert.deepEqual(
    stains.map(({ w, h }) => [w, h]),
    [[1800 * 1.1, 165]],
  );
  assert.deepEqual(
    [view.scale.x, view.x, view.y, view.alpha],
    [1 / 1.1, -900, -14, 0.88],
  );
  gore.stain(-861, 0, 1, 1);
  gore.stain(861, 0, 1, 1);
  gore.stains.flush();
  assert.deepEqual(counts(), [1, 0, 0]);
  gore.stain(860, 6, 0xc81e2e, 2);
  gore.stain(860, 6, 0x449933, 0.5);
  assert.deepEqual(counts(), [1, 6, 0]);
  gore.stains.flush();
  gore.stains.flush();
  assert.deepEqual(counts(), [1, 6, 1]);
  assert.deepEqual(colors, [0xc81e2e, 0x449933]);
  const first = batches[0]?.[0];
  if (!first) throw new Error('No blood landed');
  assert.equal(first.texture, splat);
  assert.deepEqual(
    [first.x, first.y, first.alpha, first.anchor.x, first.anchor.y],
    [1760 * 1.1, 22, 0.8, 0.5, 0.5],
  );
  assert.deepEqual(
    [first.scale.x, first.scale.y, first.rotation],
    [1.9, 1.4, 0],
  );
  gore.stain(-860, 12, 0xffcc00, 1);
  gore.stains.flush();
  assert.deepEqual(colors, [0xc81e2e, 0x449933, 0xffcc00]);
  assert.equal(batches[1]?.[0], first);
  assert.equal(first.x, 40 * 1.1);
});

void test('a full spray spills in order into bounded draws and releases every retained sprite on exit', async (t) => {
  const { gore, roots, batches, colors, live } = await floor(t);
  for (let i = 0; i < 321; i += 1) gore.stain(0, 12, i, 1);
  gore.stains.flush();
  assert.deepEqual(
    batches.map((b) => b.length),
    [...Array<number>(10).fill(32), 1],
  );
  assert.deepEqual(
    colors,
    Array.from({ length: 321 }, (_, i) => i),
  );
  const kept = new Set(batches.flat());
  assert.equal(kept.size, 32);
  assert.equal(roots.size, 2);
  gore.stain(0, 12, 7, 1);
  gore.dispose();
  gore.stains.flush();
  assert.equal(batches.length, 11);
  assert.equal([...kept].filter((s) => s.destroyed).length, 32);
  assert.deepEqual(
    [...roots].map((s) => s.destroyed),
    [true, true],
  );
  assert.deepEqual(live(), []);
});

void test('restoration clears pending blood without undoing travel and a new realm scrubs and recentres the strip', async (t) => {
  const { gore, restore, roots, colors, counts } = await floor(t);
  gore.slide(17);
  gore.stain(0, 12, 1, 1);
  gore.stains.flush();
  gore.stain(0, 12, 2, 1);
  const marks = [...roots].find((root) => root.children.length > 0);
  if (!marks) throw new Error('No stamp batch');
  // The previous spray left a clean batch that the new renderer cannot use.
  marks.enableRenderGroup();
  marks.renderGroup.structureDidChange = false;
  restore();
  assert.equal(marks.renderGroup.structureDidChange, true);
  gore.stains.flush();
  assert.equal(gore.stains.view.x, -917);
  assert.deepEqual(counts(), [2, 6, 1]);
  gore.stain(0, 12, 3, 1);
  gore.wipe();
  gore.stains.flush();
  assert.equal(gore.stains.view.x, -900);
  assert.deepEqual(counts(), [3, 9, 1]);
  gore.stain(0, 12, 4, 1);
  gore.stains.flush();
  assert.deepEqual(colors, [1, 4]);
});

const portrait = fitLayout({
  width: 390,
  height: 844,
  dpr: 2,
  safe: { left: 0, top: 0, right: 0, bottom: 0 },
});

void test('a Vortex burst reuses the oldest sprite and draws the latest 320 fragments above the previous gag', async (t) => {
  const { gore, layer, art, counts } = await floor(t);
  gore.spray(3000, -100, 0xff6060, 320, 1);
  gore.update(1 / 60, portrait);
  const pool = layer.children.slice() as Stamp[];
  const first = pool[0];
  if (!first) throw new Error('No spray');
  assert.equal(first.visible, false);
  const gag = layer.addChild(new Litter().view);
  const front = layer.addChild(new Litter().view);
  front.zIndex = 3;
  layer.sortChildren();
  gore.giblets(0, -110, 0xaa6600, 1, -1);
  assert.equal(layer.children.at(-1)?.uid, first.uid);
  assert.equal(first.texture, art.common('carnage/skin'));
  assert.deepEqual(
    [first.visible, first.tint, first.rotation, first.alpha, first.scale.x],
    [true, 0xffffff, 0, 1, 32 / 96],
  );
  for (let x = 1; x < 372; x++) gore.spray(x, -110, x, 1, 1);
  layer.sortChildren();
  assert.equal(layer.children.length, 322);
  assert.equal(layer.children.at(-1)?.uid, front.uid);
  assert.equal(layer.children[0], gag);
  const visible = layer.children.slice(1, -1) as Stamp[];
  assert.deepEqual(
    visible.map((p) => [p.uid, p.x, p.tint]),
    Array.from({ length: 320 }, (_, i) => {
      const x = i + 52;
      return [pool[x % 320]?.uid, x, x];
    }),
  );
  assert.equal(counts()[1], 3462);
  gore.wipe();
  assert.equal(pool.filter((p) => p.destroyed).length, 320);
  assert.equal(layer.children.length, 2);
});

void test('alternating landings leave stains newest first and recycle in age order without a splice for each drop', async (t) => {
  const { gore, layer, counts, colors } = await floor(t, 0.25);
  for (let i = 0; i < 320; i += 1) gore.spray(0, i % 2 ? -200 : 7, i, 1, 0, 0);
  const ids = () => layer.children.map((s) => s.uid);
  const pool = ids();
  const landed = pool.filter((_, i) => i % 2 === 0);
  const flying = pool.filter((_, i) => i % 2 === 1);
  const active = gore['bits'];
  const cuts = t.mock.fn(active.splice);
  active.splice = cuts;
  gore.update(1 / 60, portrait);
  Reflect.deleteProperty(active, 'splice');
  gore.stains.flush();
  assert.deepEqual(
    colors,
    Array.from({ length: 160 }, (_, i) => 318 - i * 2),
  );
  assert.deepEqual(counts(), [1, 2240, 5]);
  assert.deepEqual(ids(), flying);
  gore.partSpray({ x: 0, y: -200 });
  assert.deepEqual(
    gore.backspray.children.map((s) => s.uid),
    flying,
  );
  gore.spray(0, -120, 0xaa3300, 161, 1);
  assert.deepEqual(ids(), [...landed, flying[0]]);
  assert.equal(gore['bits'], active);
  assert.equal(cuts.mock.callCount(), 0);
});

void test('a landed spray leaves the stage, lends a tooth to the inquest and frees the other fragments on dispose', async (t) => {
  const { gore, layer } = await floor(t, 0.25);
  gore.spray(0, -50, 0xb0ff00, 3, 1);
  const original = layer.children.slice();
  gore.update(1, portrait);
  assert.equal(layer.children.length, 0);
  assert.equal(original.filter((p) => p.destroyed).length, 0);
  gore.giblets(0, -50, 0x666666, 1, -1);
  const [tooth] = gore.liftTeeth();
  if (!tooth) throw new Error('No loose tooth');
  assert.equal(original.includes(tooth), true);
  const gag = layer.addChild(new Litter().view);
  gag.addChild(tooth);
  gore.spray(0, -50, 0xb0ff00, 3, -1);
  const fresh = layer.children.slice(1);
  assert.equal(fresh.length, 3);
  assert.equal(fresh.filter((p) => original.includes(p)).length, 2);
  assert.equal(tooth.parent, gag);
  gore.update(1, portrait);
  gore.dispose();
  assert.equal(fresh.filter((p) => p.destroyed).length, 3);
  assert.equal(tooth.destroyed, false);
});

void test('a flip carries only nearby spray below the turning pony until those drops land or get reused', async (t) => {
  const { gore, layer, counts } = await floor(t);
  const actors = new Litter().view;
  const pony = actors.addChild(new Litter().view);
  pony.zIndex = 7;
  actors.addChild(gore.backspray);
  t.after(() => actors.destroy({ children: true }));
  actors.sortChildren();
  assert.equal(actors.children[0], gore.backspray);
  gore.spray(90, -217, 0xffa53a, 2, 1);
  gore.spray(253, -217, 0xffa53a, 1, 1);
  gore.spray(0, -19, 0xffa53a, 1, 1);
  gore.giblets(90, -217, 0xff0000, 1, 1);
  const drops = layer.children.slice();
  const before = counts();
  gore.update(0, portrait);
  gore.partSpray({ x: 90, y: -217 }, -216);
  assert.deepEqual(
    gore.backspray.children.map((c) => c.uid),
    drops.slice(0, 2).map((c) => c.uid),
  );
  assert.deepEqual(
    layer.children.map((c) => c.uid),
    drops.slice(2).map((c) => c.uid),
  );
  for (const drop of gore.backspray.children) {
    assert.deepEqual(
      [drop.x, drop.y, drop.alpha, drop.visible],
      [90, -217, 1, true],
    );
  }
  gore.update(0, portrait);
  assert.deepEqual(counts(), before);
  assert.equal(gore.backspray.children.length, 2);
  gore.spray(90, -217, 0xffa53a, 316, 1);
  assert.equal(gore.backspray.children.length, 1);
  assert.equal(layer.children.at(-1)?.uid, drops[0]?.uid);
  gore.update(1, portrait);
  assert.equal(gore.backspray.children.length, 0);
});

void test('a fresh spray parts only at Buttercup’s moving eye after either turn and stays in front once she is gone', async (t) => {
  const { gore, layer, counts } = await floor(t);
  const { pony, state, draw } = ponyRing(t);
  const fringe = pony.view.getChildByLabel('fringe', true);
  if (!fringe) throw new Error('Missing portrait');
  for (const side of [-1, 1] as const) {
    state.pony.aim = side;
    state.step += 12;
    state.time += 0.1;
    pony.kick(state, { type: 'kick', side, grade: 'perfect', d: 106, y: 93 });
    draw();
    const p = fringe.toGlobal({ x: 7.7, y: -4.6 });
    gore.spray(p.x, p.y, 0xff0000, 1, side);
    gore.spray(p.x, p.y - 47, 0xff0000, 1, side);
    gore.spray(p.x, p.y - 49, 0xff0000, 1, side);
    gore.spray(-p.x, p.y, 0xff0000, 1, side);
    gore.giblets(p.x, p.y, 0xff0000, 1, side);
    const drops = layer.children.slice();
    const before = counts();
    gore.partSpray(pony.eye);
    assert.deepEqual(
      gore.backspray.children.map((q) => q.uid),
      drops.slice(0, 2).map((q) => q.uid),
    );
    assert.deepEqual(
      layer.children.map((q) => q.uid),
      drops.slice(2).map((q) => q.uid),
    );
    assert.deepEqual(counts(), before);
    gore.wipe();
    assert.equal(gore.backspray.children.length, 0);
  }
  const eye = fringe.toGlobal({ x: 7.7, y: -4.6 });
  pony.vanish(true);
  gore.spray(eye.x, eye.y, 0xff0000, 1, 1);
  gore.partSpray(pony.eye);
  assert.equal(layer.children.length, 1);
  assert.equal(gore.backspray.children.length, 0);
});

void test('a split kick lifts both shoes above their spray but keeps the blood over the victims and the teeth in front', async (t) => {
  const { gore, layer, counts } = await floor(t);
  const eye = { x: 55, y: -112 };
  const left = { x: -178, y: -67 };
  const right = { x: 161, y: -148 };
  gore.spray(left.x, left.y, 0xbc2727, 1, -1);
  gore.spray(right.x + 21, right.y, 0xbc2727, 1, 1);
  gore.spray(right.x + 23, right.y, 0xbc2727, 1, 1);
  gore.giblets(left.x, left.y, 0xbc2727, 1, -1);
  const drops = layer.children.slice();
  const rolls = counts();
  gore.partSpray(eye, undefined, left, right);
  assert.equal(layer.children.length, 2);
  assert.equal(layer.children[0], drops[2]);
  assert.equal(layer.children[1], drops[3]);
  const spray = gore.heelSpray;
  assert.equal(spray.children[0], drops[0]);
  assert.equal(spray.children[1], drops[1]);
  assert.ok(spray.zIndex > CONTACT_LANE && spray.zIndex < CONTACT_LANE + 1);
  gore.partSpray(left);
  assert.equal(gore.backspray.children[0], drops[0]);
  assert.equal(spray.children[0], drops[1]);
  assert.deepEqual(counts(), rolls);
  gore.update(1, portrait);
  assert.equal(spray.children.length, 0);
});
