import assert from 'node:assert/strict';
import test, { type TestContext } from 'node:test';
import { Banner } from '../../src/view/banner';
import type { Show } from '../../src/view/show';
import { stageSpecial } from '../../src/view/specials/special-show';
import { SPECIAL_COST } from '../../src/sim/types/special';
import { STEP } from '../../src/sim/tuning';
import { SpecialPad } from '../../src/view/controls/special-pad';
import { lessonWave, marchingSheep, playButtons } from '../combat/entrants';
import { standsLayout } from '../controls/stand-fixture';
import { letteringCanvas, posterLines } from '../support/lettering';
import { theatre } from '../support/theatre';

async function bank(t: TestContext) {
  const { drawn } = letteringCanvas(t);
  const art = theatre(t);
  await art.prepareCommon();
  const pad = new SpecialPad(art);
  t.after(() => pad.view.destroy({ children: true }));
  const top = pad.view.children.at(-1);
  if (!top) throw new Error('Missing gold key');
  const phone = standsLayout(320, 568);
  const s = lessonWave(197);
  s.grid.beat = 1 / 3;
  marchingSheep(s, 30, 1);
  const read = (layout = phone) => {
    pad.update(s, layout, STEP, !!s.meter.solo);
    return posterLines(top.children)[1]?.text;
  };
  const until = (tick: number) => {
    while (s.step < tick) playButtons(s);
  };
  assert.equal(read(), 'ASSQUAKE!');
  drawn.length = 0;
  return { s, read, until, drawn, top };
}

void test('a stray POWER protects gold through a held SPECIAL, then the first fresh tap fires the saved move', async (t) => {
  const { s, read, drawn } = await bank(t);
  playButtons(s, 'P');
  assert.equal(read(), 'POWER LINK');
  playButtons(s, 'sDown');
  assert.equal(read(), 'POWER LINK');
  playButtons(s, 'sUp');
  assert.equal(read(), 'TAP TO FIRE');
  assert.equal(s.tally.lastSpecial, undefined);
  playButtons(s, 'sDown', 'sUp');
  assert.equal(read(), 'ASSQUAKE!');
  assert.equal(s.meter.special?.id, 'quake');
  assert.deepEqual(drawn, []);
});

void test('POWER points to the next playable tick at the exact end of its grace and the fire hint expires on the sim clock', async (t) => {
  const { s, read, until } = await bank(t);
  playButtons(s, 'P');
  until(168);
  assert.equal(read(), 'POWER LINK');
  playButtons(s);
  assert.equal(read(), 'TAP TO FIRE');
  const short = standsLayout(568, 320);
  assert.equal(read(short), 'TAP TO FIRE');
  until(264);
  assert.equal(read(), 'TAP TO FIRE');
  playButtons(s);
  assert.equal(read(), 'ASSQUAKE!');
  playButtons(s, 'sDown', 'sUp');
  assert.equal(s.meter.special?.id, 'quake');
});

void test('the last protected down cannot expose the bank while the eight ticks for a chord are still open', async (t) => {
  const { s, read, until } = await bank(t);
  playButtons(s, 'P');
  until(168);
  playButtons(s, 'sDown');
  until(176);
  assert.equal(read(), 'POWER LINK');
  playButtons(s);
  assert.equal(read(), 'TAP TO FIRE');
  playButtons(s, 'sUp', 'sDown', 'sUp');
  assert.equal(s.meter.special?.id, 'quake');
});

void test('the slow split chord in Cattle Scan protects gold even after the earlier POWER has aged out', async (t) => {
  const { s, read, until } = await bank(t);
  s.grid.beat = 60 / 108;
  playButtons(s, 'L');
  until(33);
  playButtons(s, 'P');
  until(67);
  playButtons(s, 'R');
  until(100);
  playButtons(s, 'R', { key: 'L', held: 'R' });
  until(167);
  playButtons(s, 'L');
  until(200);
  playButtons(s, 'R');
  until(233);
  assert.equal(read(), 'POWER LINK');
  until(265);
  assert.equal(read(), 'POWER LINK');
  playButtons(s, 'sDown', 'sUp');
  assert.equal(s.meter.special, undefined);
  assert.equal(read(), 'TAP TO FIRE');
});

void test('a full rolling score yields to a real gold press when it would drop the first POWER', async (t) => {
  const { s, read } = await bank(t);
  playButtons(s, 'P');
  for (let i = 0; i < 12; i++) playButtons(s, 'R');
  assert.equal(read(), 'POWER LINK');
  playButtons(s, 'R');
  assert.equal(read(), 'TAP TO FIRE');
  playButtons(s, 'sDown', 'sUp');
  assert.equal(s.meter.special?.id, 'quake');
});

void test('the first gold lesson yields to POWER without resurfacing over the next live tap', async (t) => {
  const { s, read } = await bank(t);
  s.tutorial = true;
  const banner = new Banner();
  t.after(() => banner.view.destroy({ children: true }));
  const layout = standsLayout(320, 568);
  stageSpecial({ banner } as Show, s, {
    type: 'special',
    stage: 'ready',
    id: 'quake',
  });
  banner.update(s, layout, STEP);
  assert.equal(
    posterLines(banner.view.children)[0]?.text.replaceAll('\n', ' '),
    'SPECIAL READY!',
  );
  playButtons(s, 'P');
  banner.update(s, layout, STEP);
  assert.equal(read(), 'POWER LINK');
  assert.equal(banner.speaking, false);
  playButtons(s, 'sDown', 'sUp');
  banner.update(s, layout, STEP);
  assert.equal(read(), 'TAP TO FIRE');
  assert.equal(banner.speaking, false);
});

void test('the twentieth kick under a held ordinary SPECIAL never claims a POWER link', async (t) => {
  const { s, read } = await bank(t);
  s.tally.hits = SPECIAL_COST - 1;
  marchingSheep(s, STEP, -1);
  playButtons(s, 'sDown', 'L');
  assert.equal(s.tally.hits, SPECIAL_COST);
  assert.equal(read(), 'ASSQUAKE!');
  playButtons(s, 'sUp');
  assert.equal(read(), 'ASSQUAKE!');
  assert.equal(s.meter.special, undefined);
});

void test('a protected Meat Copter keeps the teeth and icon in place while the short captions change on a phone', async (t) => {
  const { s, read, top } = await bank(t);
  const layout = standsLayout(390, 844);
  s.tally.drawnSpecial = 'copter';
  const teeth = top.getChildByLabel('unfilled quarters', true)?.parent;
  if (!teeth) throw new Error('Missing charge teeth');
  const icon = top.children.find((child) => 'texture' in child);
  if (!icon) throw new Error('Missing attack icon');
  const place = () => [
    teeth.x,
    teeth.y,
    teeth.width,
    icon.x,
    icon.y,
    icon.width,
  ];
  assert.equal(read(layout), 'MEAT COPTER!');
  const resting = place();
  playButtons(s, 'P');
  assert.equal(read(layout), 'POWER LINK');
  assert.deepEqual(place(), resting);
  playButtons(s, 'sDown', 'sUp');
  assert.equal(read(layout), 'TAP TO FIRE');
  assert.deepEqual(place(), resting);
});
