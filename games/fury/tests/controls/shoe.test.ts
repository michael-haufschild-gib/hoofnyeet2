import assert from 'node:assert/strict';
import test from 'node:test';
import { random } from '../../../../packages/core/src/index';
import { furyControls, type PadBox } from '../../src/controls';
import { FuryArt } from '../../src/view/art';
import { Keycap } from '../../src/view/controls/keycap';
import { StrikeRings } from '../../src/view/controls/shoe';
import { PadStains } from '../../src/view/gear/stains';

const safe = { top: 0, right: 0, bottom: 0, left: 0 };
const tall = furyControls({ width: 390, height: 844, safe, dpr: 2 });
const wide = furyControls({ width: 568, height: 320, safe, dpr: 2 });

function ink(stains: PadStains) {
  return stains.view.children.filter((child) => 'anchor' in child);
}

function contains(
  item: object,
): item is { containsPoint(local: { x: number; y: number }): boolean } {
  return 'containsPoint' in item && typeof item.containsPoint === 'function';
}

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
