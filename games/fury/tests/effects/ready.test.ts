import assert from 'node:assert/strict';
import test from 'node:test';
import { Banner } from '../../src/view/banner';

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
