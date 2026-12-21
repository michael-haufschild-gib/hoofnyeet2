import assert from 'node:assert/strict';
import test, { type TestContext } from 'node:test';
import { KNOCKOUT_CUES } from '../../src/content/finish';
import { PERKS } from '../../src/sim/gear/perks';
import { createFury } from '../../src/sim/sim';
import { Banner } from '../../src/view/banner';
import { Loadout } from '../../src/view/gear/loadout';
import { epitaph } from '../../src/view/headliners/epitaph';
import { fitLayout } from '../../src/view/stage';
import { letteringCanvas, posterLines } from '../support/lettering';
import { theatre } from '../support/theatre';

async function doubleShow(t: TestContext) {
  letteringCanvas(t);
  const art = theatre(t);
  await art.load('/arcade/cast/curtain-call.webp');
  const s = createFury({ seed: 11 });
  s.stop = 38;
  s.phase = 'clear';
  s.perks = PERKS.slice(0, 36).map((entry) => entry.id);
  const gear = new Loadout(art);
  const banner = new Banner();
  t.after(() => {
    gear.view.destroy({ children: true });
    banner.view.destroy({ children: true });
  });
  const sub = epitaph('popcorn', 'blender');
  const start = () =>
    banner.show({ title: 'YEETED!', sub, ink: art.handbill('verdict') });
  const draw = (width: number, left = 0, right = left, top = 0) => {
    const safe = { left, right, top, bottom: left || right ? 21 : 0 };
    const layout = fitLayout({ width, height: 320, dpr: 2, safe });
    gear.update(s, layout, 0);
    const count = posterLines(gear.view.children)[0];
    if (!count) throw new Error('Missing perk count');
    return { layout, count };
  };
  return { s, gear, banner, start, draw, sub };
}

void test('a full gear row leaves the L39 double bill a gutter even with the last machine airborne', async (t) => {
  const { s, gear, banner, start, draw } = await doubleShow(t);
  start();
  for (const [w, cut] of [
    [568, 0],
    [568, 44],
    [480, 0],
    [568, 59],
    [568, 0],
  ] as const) {
    const { layout, count } = draw(w, cut);
    const icons = gear.view.children.filter(
      (item) => item.visible && item !== count,
    );
    const last = s.perks.at(-icons.length);
    if (!last) throw new Error('Missing last icon');
    gear.pop(last);
    gear.update(s, layout, 0);
    banner.update(s, layout, banner.speaking ? 0 : KNOCKOUT_CUES.verdict + 0.2);
    const bounds = count.getBounds();
    assert.equal(count.text, w === 568 && !cut ? '+30' : '+31');
    assert.ok(
      layout.sky.left - bounds.maxX >= 7.9,
      'count at ' + w + '/' + cut,
    );
    assert.ok(icons.every((icon) => icon.getBounds().maxX < bounds.minX - 1));
    assert.ok(icons.some((icon) => icon.width > 24));
    assert.equal(banner.view.getChildByLabel('yeeted')?.visible, true);
  }
});

void test('the shallow knockout borrows the empty centre above the double verdict without striking gear or score', async (t) => {
  const { s, banner, draw, start, sub } = await doubleShow(t);
  for (const [left, right, top] of [
    [44, 44, 0],
    [0, 59, 0],
    [59, 0, 0],
    [59, 59, 20],
  ] as const) {
    const { layout, count } = draw(480, left, right, top);
    assert.equal(layout.board.shallow, true);
    start();
    for (let i = 0; i <= 24; i++) {
      banner.update(s, layout, i === 0 ? KNOCKOUT_CUES.verdict : 1 / 120);
      const mark = banner.view.getChildByLabel('yeeted')?.getBounds();
      const line = posterLines(banner.view.children)[0];
      if (!mark || !line) throw new Error('Missing knockout bill');
      assert.equal(line.text, sub);
      assert.ok(line.height >= 12, 'double line height ' + line.height);
      assert.ok(line.getBounds().minY > count.getBounds().maxY);
      assert.ok(mark.minX > count.getBounds().maxX + 2);
      assert.ok(mark.minY > layout.board.numbersY + 17 * layout.ui);
    }
  }
});
