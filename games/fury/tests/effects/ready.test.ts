import assert from 'node:assert/strict';
import test, { type TestContext } from 'node:test';
import { specialReady } from '../../src/sim/combat/charge';
import type { FuryAction } from '../../src/sim/def';
import { createFury } from '../../src/sim/sim';
import { specialCost } from '../../src/sim/types/special';
import { STEP } from '../../src/sim/tuning';
import { Banner } from '../../src/view/banner';
import { SpecialPad } from '../../src/view/controls/special-pad';
import type { Show } from '../../src/view/show';
import { directShow } from '../../src/view/showrunner';
import { stageSpecial } from '../../src/view/specials/special-show';
import { chargedWave, marchingSheep, playButtons } from '../combat/entrants';
import { bossBout } from '../combat/late-cast';
import { standsLayout } from '../controls/stand-fixture';
import { playFury } from '../support/fury-bot';
import { letteringCanvas, posterLines } from '../support/lettering';
import { weaponStage } from '../support/weapon-stage';

void test('a ready headline waits for the first free card, then returns for every charged move', (t) => {
  const banner = new Banner();
  t.after(() => banner.view.destroy({ children: true, context: true }));
  const notice = {
    title: 'SPECIAL READY!',
    ready: 'ASSQUAKE',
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

void test('the first earned charge points to the gold button on either phone layout and an experienced run keeps the move name', (t) => {
  letteringCanvas(t);
  for (const tutorial of [true, false]) {
    const s = createFury({ seed: 11, tutorial });
    const earned = playFury(s, specialReady, 60).find(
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
      assert.equal(headline?.text.replaceAll('\n', ' '), 'SPECIAL READY!');
      assert.equal(
        action?.text.replaceAll('\n', ' '),
        layout.portrait || s.phase !== 'boss'
          ? tutorial
            ? 'PRESS GOLD FOR BOTH SIDES'
            : 'MEAT COPTER · BOTH SIDES'
          : tutorial
            ? 'PRESS GOLD'
            : 'MEAT COPTER',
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
    loadout: { pop: quiet },
    pony: { burst: quiet },
    stage: { shake: quiet, zoomPunch: quiet },
    arena: { crowd: { rave: quiet }, props: { smash: () => [] } },
    ink: { impact: quiet, lunge: quiet },
    cues: { play: (id: string) => cues.push(id) },
  } as unknown as Show;
  return { banner, show };
}

void test('an early nuke calls out the surviving boss and reserves the fried verdict for a lethal hit', async (t) => {
  const { show: supers, layout, cues } = await weaponStage(t, 320, 568);
  for (const [stop, key, verdict] of [
    [19, 'L', 'LEFT FRIED. RIGHT SINGED.'],
    [55, 'L', 'LEFT NUKED. STILL PISSED.'],
    [55, 'R', 'RIGHT NUKED. STILL PISSED.'],
  ] as const) {
    const { banner, show } = firingStage(t, supers, cues);
    const { s } = bossBout(stop);
    s.meter.weapon = 'nuke';
    s.meter.armed = true;
    const shot = playButtons(s, key).find((ev) => ev.type === 'super');
    if (!shot) assert.fail('no nuke');
    directShow(show, s, shot);
    banner.update(s, layout, 1 / 60);
    const subtitle = posterLines(banner.view.children)[1];
    assert.equal(subtitle?.text.replaceAll('\n', ' '), verdict);
    assert.ok(subtitle.width <= layout.sky.right - layout.sky.left + 0.01);
  }
});

void test('the woodchipper kills immediately during Assquake and takes the headline from the first guard tick', async (t) => {
  const { show: supers, actors, layout, cues } = await weaponStage(t, 320, 568);
  for (const delay of [0, 1, 47, 48, 83, 84]) {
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
    assert.equal(s.meter.special?.startTick, delay < 84 ? 1 : undefined);
    assert.equal(s.enemies.includes(target), false);
    assert.deepEqual(cues.slice(voices), ['chipper', 'super-wood']);
    assert.equal(actors.children.at(-1)?.zIndex, 4);
    assert.equal(title(), delay < 84 ? 'ASSQUAKE' : 'WOODCHIPPER');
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
  const s = chargedWave(12);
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
  banner.show({ title: 'TIN HATS', lesson: 'KICK THE TIN HATS!' });
  banner.update(s, short, STEP, true);
  assert.equal(posterLines(banner.view.children)[0]?.text, 'TIN HATS');
});

function lesson(show: Show, level: number, delay: number) {
  const seed = 820;
  const resume = createFury({ seed }).checkpoint;
  resume.stop = level - 1;
  resume.tally.hits = specialCost(resume.stop);
  if (level === 22) resume.tally.orbitalAt = 0;
  else resume.tally.drawnSpecial = 'quake';
  const s = createFury({ seed, resume });
  while (s.phase === 'intro') {
    for (const ev of playButtons(s))
      if (ev.type === 'wave') directShow(show, s, ev);
  }
  assert.equal(s.step, 66);
  if (delay) show.banner.update(s, standsLayout(568, 320), delay * STEP);
  while (s.step < 66 + delay) playButtons(s);
  const paid = playButtons(s, 'S').find((ev) => ev.type === 'special');
  if (!paid) assert.fail('Missing paid move');
  directShow(show, s, paid);
  return s;
}

void test('a special during a first lesson keeps its title and punchline above the instruction on short and tall stages', async (t) => {
  const { show: supers, cues } = await weaponStage(t);
  const quake = '6.9 ON THE SHITTER SCALE';
  const laser = 'I SAID SOFT-BOILED!';
  for (const [level, delay, name, cry, line] of [
    [7, 0, 'ASSQUAKE', quake, 'KICK ON THE GOLD ARROW.'],
    [7, 55, 'ASSQUAKE', quake, 'KICK ON THE GOLD ARROW.'],
    [10, 29, 'ASSQUAKE', quake, 'KICK TO AIM THE FRIDGE.'],
    [14, 52, 'ASSQUAKE', quake, 'KICK THE TIN HATS!'],
    [16, 37, 'ASSQUAKE', quake, 'CLEAN KICKS AIM THE CREW.'],
    [22, 24, 'JEWISH SPACE LASER', laser, 'CLEAN KICKS AIM THE CREW.'],
  ] as const) {
    const { banner, show } = firingStage(t, supers, cues);
    const s = lesson(show, level, delay);
    for (const layout of [
      standsLayout(568, 320),
      standsLayout(320, 568),
      standsLayout(1024, 1366),
    ]) {
      banner.update(s, layout, 1 / 30);
      const [title, sub] = posterLines(banner.view.children);
      assert.equal(title?.text.replaceAll('\n', ' '), name);
      if (level === 22) {
        assert.equal(sub?.text, line);
        assert.ok(sub.height >= 10);
        assert.ok(sub.y + sub.height / 2 <= layout.sky.bottom + 0.01);
        assert.ok(sub.width <= layout.sky.right - layout.sky.left + 0.01);
        assert.ok(title.y + title.height / 2 <= sub.y - sub.height / 2 + 0.01);
        continue;
      }
      assert.equal(sub?.text, cry + '\n' + line);
      assert.ok(sub.height >= 22, level + ' / ' + sub.height);
      assert.ok(sub.width <= layout.sky.right - layout.sky.left + 0.01);
      assert.ok(sub.y + sub.height / 2 <= layout.sky.bottom + 0.01);
      assert.equal(banner.view.children.length, 3);
    }
  }
});

void test('an automatic weapon after a special keeps the opening instruction once and leaves later moves unadorned', async (t) => {
  const { show: supers, layout, cues } = await weaponStage(t);
  for (const delay of [55, 160]) {
    const { show, banner } = firingStage(t, supers, cues);
    const s = lesson(show, 7, delay);
    banner.update(s, layout, 84 * STEP);
    while (s.step < 67 + delay + 83) playButtons(s);
    marchingSheep(s, s.time + 1, 1);
    s.meter.armed = true;
    s.meter.meter = 1;
    s.meter.weapon = 'chipper';
    const auto = playButtons(s, 'R').find((ev) => ev.type === 'super');
    if (!auto) assert.fail('Missing automatic volley');
    directShow(show, s, auto);
    banner.update(s, layout, STEP);
    const [title, sub] = posterLines(banner.view.children);
    assert.equal(title?.text, 'WOODCHIPPER');
    assert.equal(
      sub?.text.split('KICK ON THE GOLD ARROW.').length,
      delay === 55 ? 2 : 1,
    );
  }
});

void test('the level 22 queue waits until the chicken has left the satellite before posting the Gibletrix', async (t) => {
  const { show: supers, cues, layout } = await weaponStage(t, 320, 568);
  const { banner, show } = firingStage(t, supers, cues);
  const s = lesson(show, 22, 24);
  banner.queue({ title: 'THE GIBLETRIX' });
  while (s.step < 283) {
    if (s.step === 269) banner.show({ title: 'DOUBLE YEET', minor: true });
    banner.update(s, layout, 2 * STEP);
    if (s.step >= 229 && s.step < 281)
      assert.equal(
        posterLines(banner.view.children)[0]?.text,
        'I SAID SOFT-BOILED!',
      );
    playButtons(s);
    playButtons(s);
  }
  banner.update(s, layout, 2 * STEP);
  assert.equal(s.meter.special, undefined);
  assert.equal(posterLines(banner.view.children)[0]?.text, 'THE GIBLETRIX');
});

void test('the satellite keeps one clear headline between the two boss plates then answers the split with a punchline', async (t) => {
  const { show: supers, cues, layout } = await weaponStage(t, 568, 320);
  const { banner, show } = firingStage(t, supers, cues);
  const { s } = bossBout(34);
  s.tally.orbitalAt = 0;
  s.tally.hits = specialCost(s.stop);
  const paid = playButtons(s, 'S').find((ev) => ev.type === 'special');
  if (!paid) assert.fail('Missing paid move');
  directShow(show, s, paid);
  const line = (dt: number) => {
    banner.update(s, layout, dt);
    const visible = posterLines(banner.view.children);
    assert.equal(visible.length, 1);
    const label = visible[0];
    if (!label) assert.fail('Missing satellite headline');
    assert.ok(
      label.width <= layout.sky.ring.right - layout.sky.ring.left + 0.01,
    );
    assert.ok(label.height >= 10);
    assert.ok(
      label.y + label.height / 2 <= layout.sky.ring.top + 24 * layout.ui + 0.01,
    );
    return label.text;
  };
  assert.equal(line(0.25), 'JEWISH SPACE LASER');
  banner.show({ title: 'THE BOOT', sub: 'SIZE NINE HUNDRED', move: 'auto' });
  assert.equal(line(0.26), 'JEWISH SPACE LASER');
  assert.equal(line(0.4), 'I SAID SOFT-BOILED!');
});

void test('the SPECIAL button shows the kick count for each landing then keeps the name visible while firing', async (t) => {
  const { art } = await weaponStage(t);
  const pad = new SpecialPad(art);
  t.after(() => pad.view.destroy({ children: true }));
  const top = pad.view.children.at(-1);
  if (!top) assert.fail('Missing SPECIAL key');
  const s = chargedWave(1);
  marchingSheep(s, 8, -1);
  const layout = standsLayout(320, 568);
  const subtitle = () => {
    pad.update(s, layout, STEP);
    return posterLines(top.children).at(-1)?.text;
  };
  s.tally.hits -= 5;
  for (let hits = 0; hits < 5; hits++) {
    assert.equal(subtitle(), hits + '/5 KICKS');
    s.tally.hits++;
  }
  assert.equal(subtitle(), 'DUNG FU!');
  playButtons(s, 'S');
  assert.equal(subtitle(), 'DUNG FU!');
});
