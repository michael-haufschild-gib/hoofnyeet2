import assert from 'node:assert/strict';
import test, { type TestContext } from 'node:test';
import { specialReady } from '../../src/sim/combat/charge';
import type { FuryAction } from '../../src/sim/def';
import { createFury } from '../../src/sim/sim';
import { STEP } from '../../src/sim/tuning';
import { Banner } from '../../src/view/banner';
import { SpecialPad } from '../../src/view/controls/special-pad';
import type { Show } from '../../src/view/show';
import { directShow } from '../../src/view/showrunner';
import { stageSpecial } from '../../src/view/specials/special-show';
import { chargedWave, marchingSheep, playButtons } from '../combat/entrants';
import { standsLayout } from '../controls/stand-fixture';
import { playFury } from '../support/fury-bot';
import { letteringCanvas, posterLines } from '../support/lettering';
import { weaponStage } from '../support/weapon-stage';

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

function firingStage(t: TestContext, supers: Show['supers'], cues: string[]) {
  const banner = new Banner();
  t.after(() => banner.view.destroy({ children: true, context: true }));
  const quiet = () => {};
  const show = {
    banner,
    supers,
    pony: { burst: quiet },
    stage: { shake: quiet, zoomPunch: quiet },
    arena: { crowd: { rave: quiet }, props: { smash: () => [] } },
    ink: { impact: quiet, lunge: quiet },
    cues: { play: (id: string) => cues.push(id) },
  } as unknown as Show;
  return { banner, show };
}

void test('the woodchipper kills immediately during Assquake and takes the headline only from tick 48', async (t) => {
  const { show: supers, actors, layout, cues } = await weaponStage(t, 320, 568);
  for (const delay of [0, 1, 47, 48]) {
    const { banner, show } = firingStage(t, supers, cues);
    const s = chargedWave();
    const target = marchingSheep(s, 1.7, 1);
    marchingSheep(s, 2, -1);
    s.meter.armed = true;
    s.meter.meter = 1;
    s.meter.weapon = 'chipper';
    const title = () => posterLines(banner.view.children)[0]?.text;
    const voices = cues.length;
    function play(...input: FuryAction[]) {
      for (const event of playButtons(s, ...input)) {
        if (event.type === 'super' || event.type === 'special')
          directShow(show, s, event);
      }
    }
    if (delay === 0) play('S', 'R');
    else {
      play('S');
      for (let i = 1; i < delay; i++) playButtons(s);
      play('R');
    }
    // Both cues can arrive between paints. Priority belongs to the input ticks.
    banner.update(s, layout, STEP);
    assert.equal(s.meter.special?.startTick, 1);
    assert.equal(s.enemies.includes(target), false);
    assert.deepEqual(cues.slice(voices), ['chipper', 'super-wood']);
    assert.equal(actors.children.at(-1)?.zIndex, 4);
    assert.equal(title(), delay < 48 ? 'ASSQUAKE' : 'WOODCHIPPER');
    banner.update(s, layout, 1.6);
    assert.equal(banner.speaking, false);
  }
});

void test('Pain Train spends its charge mid-somersault and keeps the name on the key through both turns', async (t) => {
  const { art, show: supers, cues } = await weaponStage(t);
  const { banner, show } = firingStage(t, supers, cues);
  const pad = new SpecialPad(art);
  t.after(() => {
    pad.view.destroy({ children: true });
  });
  const top = pad.view.children.at(-1);
  if (!top) assert.fail('Missing SPECIAL key');
  const s = chargedWave(44);
  s.meter.detonationTick = s.step;
  marchingSheep(s, 1, -1);
  while (s.step < 47) playButtons(s);
  const fire = playButtons(s, 'S').find((e) => e.type === 'special');
  if (fire?.type !== 'special') assert.fail('Missing paid move');
  assert.deepEqual(fire, { type: 'special', id: 'runaway', stage: 'fire' });
  stageSpecial(show, s, fire);
  while (s.step < 58) playButtons(s);
  const short = standsLayout(568, 320);
  for (const layout of [short, standsLayout(320, 568)]) {
    const dt = layout === short ? STEP * 10 : 0;
    banner.update(s, layout, dt, true);
    pad.update(s, layout, dt);
    assert.deepEqual(
      posterLines(top.children).map((word) => word.text),
      ['SPECIAL', 'PAIN TRAIN!'],
    );
    assert.equal(banner.speaking, false);
    assert.equal(banner.room(s), 'wave');
  }
  while (s.step < 95) playButtons(s);
  s.meter.armed = true;
  s.meter.meter = 1;
  s.meter.weapon = 'chipper';
  marchingSheep(s, s.time + 0.4, 1);
  const auto = playButtons(s, 'R').find((e) => e.type === 'super');
  if (!auto) assert.fail('Missing automatic volley');
  directShow(show, s, auto);
  while (s.step < 110) playButtons(s);
  assert.equal(s.meter.detonationTick, undefined);
  banner.update(s, short, 14 * STEP, true);
  assert.deepEqual(cues.slice(-2), ['chipper', 'super-wood']);
  assert.equal(banner.speaking, false);
  banner.update(s, short, 0);
  assert.equal(banner.speaking, false);
  banner.show({ title: 'TIN HATS', lesson: true });
  banner.update(s, short, STEP, true);
  assert.equal(posterLines(banner.view.children)[0]?.text, 'TIN HATS');
});
