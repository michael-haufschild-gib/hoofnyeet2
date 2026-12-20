import assert from 'node:assert/strict';
import test from 'node:test';
import { bossBout } from '../combat/late-cast';
import { Banner } from '../../src/view/banner';
import { Wiper } from '../../src/view/gear/wiper';
import { Lens } from '../../src/view/shaders/lens';
import { letteringCanvas } from '../support/lettering';
import { shaderCanvas } from '../support/shader-canvas';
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

function uniform(lens: Lens, key: string) {
  const glass: unknown = lens.view.shader?.resources.glass;
  if (!glass || typeof glass !== 'object' || !('uniforms' in glass))
    assert.fail('No lens uniforms');
  const values: unknown = Reflect.get(Object(glass.uniforms), key);
  if (!(values instanceof Float32Array))
    throw new Error('No lens vector ' + key);
  return Array.from(values);
}

void test('the glass retains all four tints in the first visible frame and wipes them clear over a phone turn', (t) => {
  shaderCanvas(t);
  const lens = new Lens();
  const buffers = [...lens.view.geometry.buffers];
  const layout = fitLayout({ width: 390, height: 844, dpr: 2, safe });
  const screen = { width: 390, height: 1435 / 1.7 };
  let squeaks = 0;
  lens.wiper.onSqueak = () => {
    squeaks++;
  };
  try {
    lens.update(0, layout, true, screen);
    assert.equal(lens.view.visible, false);
    for (const ink of [0xee3366, 0x443322, 0x11bb55, 0xf1cc22]) {
      lens.splat(0.5, 0.25, 0.125, ink);
    }
    lens.update(0, layout, true, screen);
    assert.equal(lens.view.visible, true);
    assert.equal(lens.view.filters?.length ?? 0, 0);
    assert.equal(lens.view.scale.y, screen.height);
    assert.equal(lens.view.y, screen.height / 2);
    assert.equal(squeaks, 1);
    assert.deepEqual(uniform(lens, 'uS0'), [
      Math.fround(195 / 844),
      0.25,
      0.125,
      0,
    ]);
    assert.deepEqual(
      ['uC0', 'uC1', 'uC2', 'uC3'].map((key) =>
        uniform(lens, key).map((v) => Math.round(v * 255)),
      ),
      [
        [238, 51, 102, 255],
        [68, 51, 34, 255],
        [17, 187, 85, 255],
        [241, 204, 34, 255],
      ],
    );
    const wide = fitLayout({ width: 844, height: 390, dpr: 2, safe });
    lens.update(0.21, wide, true, { width: screen.height, height: 390 });
    assert.equal(lens.view.scale.x, screen.height);
    assert.equal(lens.view.y, 195);
    assert.equal(lens.wiper.view.visible, true);
    lens.update(0.1, wide, true, wide);
    assert.equal(lens.view.visible, false);
    assert.equal(lens.wiper.view.visible, true);
    lens.splat(0.125, 0.75, 0.05, 0xfffefe);
    lens.update(0, wide, false, wide);
    assert.equal(lens.view.visible, true);
    assert.equal(uniform(lens, 'uS0')[1], 0.75);
    lens.clear();
    assert.equal(lens.view.visible, false);
    for (const key of ['uS0', 'uS1', 'uS2', 'uS3']) {
      assert.deepEqual(uniform(lens, key), [0, 0, 0, 99]);
    }
  } finally {
    lens.dispose();
    lens.wiper.view.destroy({ children: true });
  }
  assert.deepEqual(
    buffers.map((buffer) => buffer.destroyed),
    [true, true, true],
  );
});

void test('the Boot keeps its title and its landing clear of combo calls until the pony is back on its feet', (t) => {
  letteringCanvas(t);
  const banner = new Banner();
  t.after(() => banner.view.destroy({ children: true }));
  const layout = fitLayout({ width: 320, height: 568, dpr: 2, safe });
  const { s } = bossBout(0);
  s.phase = 'wave';
  const footwork = { code: 'LLRR.LLR', side: -1 } as const;
  const move = { id: 'copter', startTick: 0, atHit: 20 } as const;
  s.meter.special = { ...move, caught: [], footwork };
  const call = { title: 'MEGA YEET', minor: 'streak' } as const;
  banner.show({ title: 'BOOT OF JUSTICE', move: 'special', span: 1.36 });
  banner.update(s, layout, 0.1);
  assert.equal(banner.speaking, true);
  s.step = 179;
  banner.update(s, layout, 1.39);
  banner.show(call);
  banner.update(s, layout, 0.01);
  assert.equal(banner.speaking, false);
  delete s.meter.special;
  s.step = 212;
  s.meter.guard = { atHit: 20, footwork, untilTick: 300 };
  banner.show(call);
  banner.update(s, layout, 0.1);
  assert.equal(banner.speaking, false);
  banner.show({ title: 'SWITCH TRICKS!', minor: true });
  banner.update(s, layout, 0.1);
  assert.equal(banner.speaking, true);
  banner.show(call);
  banner.update(s, layout, 0.1);
  delete s.meter.guard;
  s.step = 300;
  banner.update(s, layout, 0.1);
  assert.equal(banner.speaking, false);
  s.meter.special = { ...move, caught: [], startTick: 300 };
  banner.show(call);
  banner.update(s, layout, 0.1);
  assert.equal(banner.speaking, true);
});
