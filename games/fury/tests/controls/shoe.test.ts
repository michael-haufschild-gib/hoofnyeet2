import assert from 'node:assert/strict';
import test from 'node:test';
import { random } from '../../../../packages/core/src/index';
import { demolitionPads, furyControls, type PadBox } from '../../src/controls';
import { STRIKE_CUE } from '../../src/sim/combat/carry';
import { placeEnemy } from '../../src/sim/combat/paths';
import { STRIKE, STEP } from '../../src/sim/tuning';
import { FuryArt } from '../../src/view/art';
import { Keycap } from '../../src/view/controls/keycap';
import { StrikeRings } from '../../src/view/controls/shoe';
import { PadStains } from '../../src/view/gear/stains';
import { marchingSheep } from '../combat/entrants';
import { kickFloor } from './stand-fixture';

const safe = { top: 0, right: 0, bottom: 0, left: 0 };
const tall = furyControls({ width: 390, height: 844, safe, dpr: 2 });
const wide = furyControls({ width: 568, height: 320, safe, dpr: 2 });

function checkStroke(xy: Float32Array, x: number, due: number) {
  const radius = 30 + 150 * due;
  const height = 9 + 0.3 * (150 * due);
  const n = Math.ceil(2.3 * Math.sqrt(radius + height));
  assert.equal(xy.length, 16 * n + 8);
  assert.deepEqual(xy.slice(0, 4), xy.slice(-4));
  for (let i = 0; i < 4 * n; i++) {
    const offset = 4 + 4 * i;
    const [a, b, c, d] = xy.subarray(offset, offset + 4);
    if (
      a === undefined ||
      b === undefined ||
      c === undefined ||
      d === undefined
    )
      throw new Error('Missing edge');
    const angle = (Math.PI * i) / (2 * n);
    assert.ok(Math.abs((a + c) / 2 - x - radius * Math.cos(angle)) < 0.00002);
    assert.ok(Math.abs((b + d) / 2 - 10 - height * Math.sin(angle)) < 0.00002);
    // Thickness is measured perpendicular to each edge, including at the narrow tips.
    for (const edge of [angle - Math.PI / (4 * n), angle + Math.PI / (4 * n)]) {
      const nx = 0.3 * Math.cos(edge);
      const ny = Math.sin(edge);
      const width = ((c - a) * nx + (d - b) * ny) / Math.hypot(nx, ny);
      assert.ok(Math.abs(width - 4) < 0.00004);
    }
  }
}

void test('both floor cues close with a four-unit stroke through every segment count on the same backing buffers', async (t) => {
  const { s, marks, draw, cue, far } = await kickFloor(t);
  const pair = [
    marchingSheep(s, STRIKE_CUE, -1),
    marchingSheep(s, STRIKE_CUE, 1),
  ];
  const buffers = [...cue.geometry.buffers, ...far.geometry.buffers];
  const vertices = cue.geometry.positions.buffer;
  const indices = cue.geometry.indices.buffer;
  const sizes = new Set<number>();
  const end = Math.round(STRIKE_CUE / STEP);
  for (let tick = 0; tick <= end; tick++) {
    s.time = tick * STEP;
    for (const sheep of pair) placeEnemy(sheep, s.time);
    draw();
    const due = Math.max(0, STRIKE_CUE - s.time);
    for (const spot of [cue, far]) {
      const g = spot.geometry;
      assert.equal(spot.visible, true);
      assert.equal(spot.alpha, 0.9 - 0.7 * due);
      assert.equal(spot.batched, true);
      assert.equal(spot.autoUpdate, false);
      checkStroke(g.positions, spot === cue ? -STRIKE : STRIKE, due);
      assert.equal(g.indices.length, 3 * (g.positions.length / 2 - 2));
      assert.ok(g.indices.every((v, i) => v === Math.floor(i / 3) + (i % 3)));
      sizes.add(g.positions.length);
    }
    assert.equal(cue.geometry.positions.buffer, vertices);
    assert.equal(cue.geometry.indices.buffer, indices);
  }
  assert.equal(sizes.size, 20);
  let writes = 0;
  cue.geometry.on('update', () => {
    writes++;
  });
  draw();
  assert.equal(writes, 0);
  const retained = cue.geometry.positions.slice();
  cue.unload();
  cue.geometry.unload();
  for (const b of buffers) b.unload();
  draw();
  assert.deepEqual(cue.geometry.positions, retained);
  marks.destroy({ children: true, context: true });
  for (const buffer of buffers) assert.equal(buffer.destroyed, true);
});

void test('a scuffed hoof recovers its original plate after every reload and releases inactive plates at exit', async (t) => {
  const { s, marks, draw, left } = await kickFloor(t);
  const idle = left.context;
  s.stop = 24;
  const sheep = marchingSheep(s, 0.6, -1);
  s.time = sheep.at;
  placeEnemy(sheep, s.time);
  draw();
  const loaded = left.context;
  const arrow = loaded.instructions.at(-1);
  assert.notEqual(loaded, idle);
  s.pony.scuffedUntil = { [-1]: 1 };
  draw();
  const hot = left.context;
  assert.notEqual(hot, loaded);
  assert.notEqual(hot, idle);
  loaded.unload();
  for (let i = 0; i < 10; i++) {
    s.pony.scuffedUntil = {};
    draw();
    assert.equal(left.context, loaded);
    assert.equal(left.context.instructions.at(-1), arrow);
    s.pony.scuffedUntil = { [-1]: 1 };
    draw();
    assert.equal(left.context, hot);
  }
  s.enemies.length = 0;
  draw();
  assert.equal(left.context, idle);
  marks.destroy({ children: true, context: true });
  for (const ink of [hot, loaded, idle]) assert.equal(ink.destroyed, true);
});

function ink(stains: PadStains) {
  return stains.view.children.filter((child) => 'anchor' in child);
}

function contains(
  item: object,
): item is { containsPoint(local: { x: number; y: number }): boolean } {
  return 'containsPoint' in item && typeof item.containsPoint === 'function';
}

function checkFace(box: PadBox, side: -1 | 0 | 1) {
  const cap = new Keycap(side);
  try {
    cap.lay(box, 0xcc3355, 0);
    const base = cap.view.children[0];
    const face = cap.top.children[0];
    if (!base || !face || !contains(base) || !contains(face))
      assert.fail('Missing button layers');
    const center = { x: box.x + box.w / 2, y: box.y + box.h / 2 };
    assert.equal(base.containsPoint(base.toLocal(center)), false);
    cap.press();
    for (let step = 0; step <= 10; step++) {
      cap.lay(box, 0xcc3355, 1 / 72);
      assert.equal(face.containsPoint(face.toLocal(center)), true);
    }
    assert.equal(cap.top.y, 0);
  } finally {
    cap.view.destroy({ children: true, context: true });
  }
}

void test('the three or four thumb pads and both demolition pedals leave the concealed centre open behind a solid moving face', () => {
  for (const [width, height] of [
    [320, 480],
    [390, 844],
    [568, 320],
    [844, 390],
    [1280, 720],
    [768, 1024],
  ] as const) {
    const view = { width, height, safe, dpr: 2 };
    for (const device of ['mobile', 'desktop'] as const) {
      for (const power of [false, true]) {
        const layout = furyControls(view, device, power);
        const { L, R, P, S } = layout.pads;
        assert.equal(P.w > 0, power);
        checkFace(L, -1);
        checkFace(R, 1);
        checkFace(S, 0);
        if (!power) continue;
        checkFace(P, 0);
        const larger = demolitionPads(layout);
        checkFace(larger.L, -1);
        checkFace(larger.R, 1);
      }
    }
  }
});

function maskOn(stains: PadStains, cap: Keycap, box: PadBox) {
  const mask = stains.view.mask;
  if (!mask || typeof mask === 'number' || !contains(mask))
    throw new Error('Missing hoof mask');
  const at = (x: number, y: number) => {
    const local = mask.toLocal({
      x: box.x + x * box.w,
      y: box.y + cap.top.y + y * cap.faceHeight,
    });
    return mask.containsPoint(local);
  };
  assert.equal(at(0.5, 0.5), true);
  assert.equal(at(0.02, 0.02), false);
  assert.equal(at(0.98, 0.98), false);
  assert.equal(at(0.5, 1), false);
  assert.equal(at(0.5, -0.01), false);
  return mask;
}

void test('both hooves keep their blood inside the moving rim through a press, a turn and the next wash', (t) => {
  for (const side of [-1, 1] as const) {
    const stains = new PadStains(
      new FuryArt().common('carnage/splat'),
      random(114),
    );
    const cap = new Keycap(side);
    cap.top.addChild(stains.view);
    t.after(() => cap.view.destroy({ children: true }));
    const key = side === -1 ? 'L' : 'R';
    const fit = (box: PadBox) => {
      cap.lay(box, 0xcc3355, 0.2);
      stains.lay(box, cap.faceHeight, side, 0.2);
      return maskOn(stains, cap, box);
    };
    for (let i = 0; i < 30; i += 1) stains.splash();
    const first = fit(tall.pads[key]);
    assert.equal(ink(stains).length, 8);
    assert.equal(first.scale.x, -side);
    const startY = first.toGlobal({ x: 0, y: 0 }).y;
    cap.press();
    assert.equal(fit(tall.pads[key]), first);
    assert.ok(cap.top.y > 4);
    assert.equal(first.toGlobal({ x: 0, y: 0 }).y, startY + cap.top.y);
    const next = fit(wide.pads[key]);
    assert.equal(cap.top.y, 0);
    assert.equal(next.scale.x, -side);
    assert.equal(ink(stains).length, 8);
    stains.wash();
    assert.equal(ink(stains).length, 0);
    stains.splash();
    stains.splash();
    assert.equal(ink(stains).length, 0);
    stains.splash();
    assert.equal(ink(stains).length, 1);
  }
});

void test('the near strike leads the warning rings and only the active lane carries a solid rim', (t) => {
  const rings = new StrikeRings();
  t.after(() => rings.destroy({ children: true }));
  rings.fit(1, 180, 100, 1, 0xffdf72);
  rings.cue([0.12, 0.73], false, 0.9, 1);
  const waiting = rings.children.filter((child) => child.visible);
  assert.equal(waiting.length, 2);
  assert.ok((waiting[0]?.scale.y ?? 0) > (waiting[1]?.scale.y ?? 1));
  rings.cue([0], true, 0.9, 1);
  assert.equal(rings.children.filter((child) => child.visible).length, 2);
  assert.equal(rings.children.at(-1)?.visible, true);
  rings.cue([], false, 0.9, 1);
  assert.equal(rings.visible, false);
});
