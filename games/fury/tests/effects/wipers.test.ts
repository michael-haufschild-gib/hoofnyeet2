import assert from 'node:assert/strict';
import test from 'node:test';
import { bossBout } from '../combat/late-cast';
import { Banner } from '../../src/view/banner';
import { Wiper } from '../../src/view/gear/wiper';
import { fitLayout } from '../../src/view/stage';

const safe = { top: 0, right: 0, bottom: 0, left: 0 };

void test('a dirty lens clears on one stroke, leaving Buttercup and her kicking lane visible even after rotation', (t) => {
  const blades = new Wiper();
  t.after(() => blades.view.destroy({ children: true }));
  let squeaks = 0;
  let wipes = 0;
  blades.onSqueak = () => {
    squeaks++;
  };
  blades.onClear = () => {
    wipes++;
  };
  blades.update(0, 1, 320, 398);
  assert.equal(blades.view.visible, false);
  let travel = 0;
  for (let i = 0; i < 48; i++) {
    const [width, height] =
      i < 28 ? ([320, 568] as const) : ([844, 390] as const);
    const { play, zoom } = fitLayout({ width, height, dpr: 2, safe });
    blades.update(1 / 60, 3, width, play);
    const [left, right] = blades.view.children;
    if (!left || !right) assert.fail('Both hinges must move');
    const gap = width / 2 - 92 * zoom;
    const edge = left.getBounds();
    const far = right.getBounds();
    assert.ok(edge.right <= gap, 'left wiper at ' + i);
    assert.ok(far.left >= width - gap, 'right wiper at ' + i);
    assert.ok(Math.abs(edge.right + far.left - width) < 0.001);
    if (i < 28 && edge.top < play / 4) travel++;
  }
  assert.ok(travel > 3);
  assert.equal(squeaks, 1);
  assert.equal(wipes, 1);
  blades.update(1, 6, 844, 390);
  assert.equal(blades.view.visible, false);
  blades.update(7, 2, 844, 390);
  assert.equal(squeaks, 2);
  blades.update(0.31, 0, 844, 390);
  assert.equal(wipes, 2);
});

void test('the last hit parks moving wipers before the judges hold up their numbers and their splatter cannot restart them', (t) => {
  const blades = new Wiper();
  t.after(() => blades.view.destroy({ children: true }));
  let starts = 0;
  blades.onSqueak = () => {
    starts++;
  };
  blades.update(0, 3, 320, 398);
  blades.update(0.17, 3, 320, 398);
  const oldAngle = blades.view.children[0]?.rotation;
  blades.update(0, null, 320, 398);
  assert.equal(blades.view.children[0]?.rotation, oldAngle);
  blades.update(0.19, null, 320, 398);
  assert.equal(blades.view.visible, false);
  blades.update(8, null, 320, 398);
  assert.equal(starts, 1);
  blades.update(0.01, 2, 320, 398);
  assert.equal(starts, 2);
});

void test('a mushroom cloud dismisses minor kill banners but keeps the billing for an incoming boss', (t) => {
  const banner = new Banner();
  t.after(() => banner.view.destroy({ children: true }));
  const layout = fitLayout({ width: 320, height: 568, dpr: 2, safe });
  const { s } = bossBout(0);
  banner.show({ title: 'TRIPLE YEET', minor: true });
  banner.update(s, layout, 0.05, true);
  assert.equal(banner.speaking, false);
  banner.update(s, layout, 0.1, false);
  assert.equal(banner.speaking, false);
  const wide = fitLayout({ width: 568, height: 320, dpr: 2, safe });
  banner.show({ title: 'THE BALER', billing: 1 });
  banner.update(s, wide, 0.05, true);
  assert.equal(banner.introducing, true);
});
