import assert from 'node:assert/strict';
import test from 'node:test';
import { specialReady } from '../../src/sim/combat/charge';
import { createFury } from '../../src/sim/sim';
import { Banner } from '../../src/view/banner';
import type { Show } from '../../src/view/show';
import { stageSpecial } from '../../src/view/specials/special-show';
import { standsLayout } from '../controls/stand-fixture';
import { playFury } from '../support/fury-bot';
import { letteringCanvas, posterLines } from '../support/lettering';

void test('a ready headline waits for the first free card, then returns for every charged move', (t) => {
  const banner = new Banner();
  t.after(() => banner.view.destroy({ children: true, context: true }));
  const notice = {
    title: 'SPECIAL READY!',
    ready: true,
    minor: true,
    color: 0xffdd66,
  } as const;
  const children = banner.view.children;
  const ordinary = children[0];
  if (!ordinary) throw new Error('Missing regular headline');
  banner.show({ title: 'LEVEL 25', color: 0x880022 });
  banner.show({ ...notice, sub: 'ASSQUAKE' });
  assert.equal(children.length, 3);
  assert.equal(ordinary.tint, 0x880022);
  banner.show({ title: 'MEAT COPTER', span: 0 });
  banner.show({ ...notice, sub: 'DUNG FU' });
  const ready = children[1];
  if (!ready) throw new Error('Missing charge headline');
  assert.equal(ready.tint, notice.color);
  banner.show({ title: 'DUNG FU', color: 0x00aa22, span: 0 });
  assert.equal(ready.visible, false);
  assert.equal(ordinary.tint, 0x00aa22);
  banner.show({ ...notice, color: 0xff11dd, sub: 'TROJAN ARSE' });
  assert.equal(ready.tint, 0xff11dd);
  assert.equal(children.length, 4);
});

void test('the first Farm charge points to the gold button on either phone layout and an experienced run keeps the move name', (t) => {
  letteringCanvas(t);
  for (const tutorial of [true, false]) {
    const s = createFury({ seed: 11, tutorial });
    const earned = playFury(s, specialReady, 15).find(
      (ev) => ev.type === 'special' && ev.stage === 'ready',
    );
    if (earned?.type !== 'special') assert.fail('Missing charge');
    assert.equal(s.tally.hits, 5);
    const banner = new Banner();
    t.after(() => banner.view.destroy({ children: true, context: true }));
    stageSpecial({ banner } as Show, s, earned);
    for (const layout of [standsLayout(320, 568), standsLayout(568, 320)]) {
      banner.update(s, layout, 1 / 60);
      const [headline, action] = posterLines(banner.view.children);
      assert.equal(headline?.text, 'SPECIAL READY!');
      assert.equal(
        action?.text.replaceAll('\n', ' '),
        tutorial ? 'PRESS GOLD FOR BOTH SIDES' : 'ASSQUAKE · BOTH SIDES',
      );
      assert.ok(action && action.height >= 18);
      assert.ok(action.width <= layout.sky.right - layout.sky.left + 0.01);
      assert.ok(action.y + action.height / 2 <= layout.sky.bottom);
    }
  }
});
