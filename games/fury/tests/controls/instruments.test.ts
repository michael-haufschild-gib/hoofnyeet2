import assert from 'node:assert/strict';
import test, { type TestContext } from 'node:test';
import { entryTime } from '../../src/sim/chart/compose';
import { wound } from '../../src/sim/combat/blast';
import { SWEEP_TIME } from '../../src/sim/combat/supers';
import { startRampage } from '../../src/sim/combat/slay';
import { Gauge } from '../../src/view/controls/gauge';
import { createFury } from '../../src/sim/sim';
import { STEP } from '../../src/sim/tuning';
import { Hud } from '../../src/view/hud';
import { chargedWave, marchingSheep, playButtons } from '../combat/entrants';
import { bossBout, bossLaunch } from '../combat/late-cast';
import { stepOnce } from '../support/fury-bot';
import { letteringCanvas, posterLines } from '../support/lettering';
import { theatre } from '../support/theatre';
import { standsLayout } from './stand-fixture';

async function scoreboard(t: TestContext, s = chargedWave()) {
  letteringCanvas(t);
  const art = theatre(t);
  await art.prepareCommon();
  const hud = new Hud(art);
  t.after(() => hud.view.destroy({ children: true }));
  const read = (width = 320, height = 568) => {
    hud.update(s, standsLayout(width, height), 1 / 60);
    return hud.view.children
      .filter((c): c is Gauge => c instanceof Gauge && c.visible)
      .map((c) => c.title.text);
  };
  return { s, read, hud };
}

for (const [tries, dt] of [
  [0, 0],
  [2, 1 / 30],
] as const) {
  void test(`the level 20 scoreboard at ${tries} retries opens on the saved score and rolls in only the next kick`, async (t) => {
    const seed = 2641;
    const resume = createFury({ seed }).checkpoint;
    resume.stop = 19;
    resume.tries = tries;
    resume.tally.score = 5_116_830;
    const { hud, s } = await scoreboard(t, createFury({ seed, resume }));
    const layout = standsLayout(568, 320);
    const points = () =>
      posterLines(hud.view.children).find(
        (line) => line.x === layout.board.scoreX,
      )?.text;
    hud.update(s, layout, dt);
    assert.equal(points(), '5,116,830');
    while (s.phase === 'intro') playButtons(s);
    marchingSheep(s, s.time + 0.02, 1);
    playButtons(s, 'R');
    assert.equal(s.tally.score, 5_117_230);
    hud.update(s, layout, 1 / 60);
    assert.equal(points(), '5,116,910');
    for (let frame = 0; frame < 24; frame++) hud.update(s, layout, 1 / 60);
    assert.equal(points(), '5,117,230');
  });
}

void test('an armed nuke shows when to wait and chimes once when the second barrel lifts, even through a phone turn', async (t) => {
  const { s, host } = bossBout(55);
  const { read, hud } = await scoreboard(t, s);
  const arc = host.path;
  if (arc.type !== 'arc') assert.fail('no arrival');
  s.meter.armed = true;
  s.meter.weapon = 'nuke';
  assert.equal(read()[0], 'NUKE · WAIT FOR 2');
  s.time = arc.at + arc.span * 0.71;
  const short = standsLayout(568, 320);
  assert.equal(hud.update(s, short, 1 / 30), true);
  assert.equal(hud.update(s, short, 1 / 30), false);
  assert.equal(read(390, 844)[0], 'NUKE BOTH!');
  s.meter.weapon = 'chipper';
  assert.equal(read()[0], 'NEXT KICK · WOODCHIPPER');
});

void test('the two-boss nuke call stays legible through the first pitch and clears on a lethal shot', async (t) => {
  const { s, host } = bossBout(46, 1028);
  const { read, hud } = await scoreboard(t, s);
  s.meter.armed = true;
  s.meter.weapon = 'nuke';
  s.meter.meter = 1;
  const short = standsLayout(568, 320);
  bossLaunch(s, host);
  assert.equal(read()[0], 'NUKE BOTH!');
  for (let i = 0; i < 48; i++) playButtons(s);
  assert.equal(hud.update(s, short, 1 / 30), false);
  assert.equal(read(390, 844)[0], 'NUKE BOTH!');
  const hit = playButtons(s, 'R');
  assert.equal(hit.find((event) => event.type === 'super')?.weapon, 'nuke');
  assert.equal(s.tally.bosses, 2);
  assert.equal(s.meter.armed, false);
  assert.equal(read()[0], 'AUTO · NUCLEAR OPTION');
});

void test('a solo arrival names the open AUTO shot and keeps both hooves free to fire', async (t) => {
  const { s, host } = bossBout(59, 820);
  const { read } = await scoreboard(t, s);
  s.meter.used = 2;
  s.meter.weapon = 'chipper';
  s.meter.armed = true;
  assert.equal(host.side, 1);
  assert.equal(read()[0], 'KICK RIGHT · WOODCHIPPER');
  assert.equal(read(568, 320)[0], 'RIGHT · WOODCHIPPER');

  const miss = structuredClone(s);
  const left = playButtons(miss, 'L');
  assert.equal(left.find((e) => e.type === 'super')?.side, -1);
  assert.equal(miss.meter.armed, false);
  assert.equal(miss.enemies[0]?.intercepted, undefined);

  const right = playButtons(s, 'R');
  assert.equal(right.find((e) => e.type === 'super')?.side, 1);
  assert.equal(host.intercepted?.damage, 23);
  bossLaunch(s, host);
  assert.equal(host.hp, 11);
  assert.equal(read()[0], 'AUTO · EVIL EYE');
});

void test('an opening shot keeps the same AUTO cue until an opposite escort can enter the sweep', async (t) => {
  const { s, host } = bossBout(59, 419);
  const { read } = await scoreboard(t, s);
  s.meter.weapon = 'jaws';
  s.meter.armed = true;
  assert.equal(read()[0], 'KICK LEFT · DENTAL PLAN');
  assert.equal(bossLaunch(s, host).side, -1);
  assert.equal(read(568, 320)[0], 'LEFT · DENTAL PLAN');
  const escort = s.chart[0];
  if (!escort) assert.fail('missing first escort');
  assert.equal(escort.side, 1);
  const at = entryTime(escort);
  while (s.time + SWEEP_TIME + STEP < at) playButtons(s);
  assert.equal(read()[0], 'KICK LEFT · DENTAL PLAN');
  playButtons(s);
  assert.equal(host.count, 1);
  assert.equal(read()[0], 'NEXT KICK · DENTAL PLAN');
  for (let i = 0; i < 180; i += 1) {
    playButtons(s);
    assert.equal(read()[0], 'NEXT KICK · DENTAL PLAN');
  }
  assert.ok(s.enemies.some((e) => e.side === 1));
});

void test('a live threat across the ring, a nuke and a final shell leave the boss AUTO cue neutral', async (t) => {
  const { s, host } = bossBout(59, 820);
  const { read } = await scoreboard(t, s);
  s.meter.armed = true;
  s.meter.weapon = 'nuke';
  assert.equal(read()[0], 'NEXT KICK · NUCLEAR OPTION');
  s.meter.weapon = 'laser';
  assert.equal(read()[0], 'KICK RIGHT · EVIL EYE');
  const other = marchingSheep(s, s.time + 0.5, -1);
  assert.equal(read()[0], 'NEXT KICK · EVIL EYE');
  wound(s, other, 1, 'kick', 'good');
  bossLaunch(s, host);
  wound(s, host, host.hp, 'blast', 'good');
  assert.equal(host.hard, true);
  assert.equal(read()[0], 'NEXT KICK · EVIL EYE');
});

void test('a full AUTO meter at the end of a wave says BANKED until there is another attacker to hit', async (t) => {
  const { s, read } = await scoreboard(t);
  s.meter.armed = true;
  s.meter.meter = 1;
  assert.deepEqual(read(), ['BANKED · WOODCHIPPER', 'RAGE']);
  marchingSheep(s, 0.6, -1);
  assert.deepEqual(read(), ['NEXT KICK · WOODCHIPPER', 'RAGE']);
  s.phase = 'clear';
  assert.deepEqual(read(568, 320), ['BANKED · WOODCHIPPER', 'RAGE']);
});

void test('an armed AUTO waits for an enemy to arrive, then names only the lane that can fire', async (t) => {
  const { s, read } = await scoreboard(t);
  s.stop = 5;
  s.meter.armed = true;
  s.meter.meter = 1;
  s.meter.weapon = 'jaws';
  marchingSheep(s, 2.15, 1);
  assert.equal(read()[0], 'BANKED · DENTAL PLAN');
  playButtons(s, 'R');
  assert.equal(s.meter.armed, true);
  while (s.step < 61) playButtons(s);
  assert.equal(read(568, 320)[0], 'BANKED · DENTAL PLAN');
  playButtons(s);
  assert.equal(read()[0], 'KICK RIGHT · DENTAL PLAN');
  assert.equal(read(568, 320)[0], 'RIGHT · DENTAL PLAN');
  playButtons(s, 'L');
  assert.equal(read(1280, 720)[0], 'KICK RIGHT · DENTAL PLAN');
  assert.equal(s.tally.whiffs, 0);
  const hit = playButtons(s, 'R');
  assert.equal(hit.find((e) => e.type === 'super')?.weapon, 'jaws');
  assert.equal(read()[0], 'AUTO · THE BOOT');
});

void test('a left target opens either kick for a nuke, while the Woodchipper needs a second lane', async (t) => {
  const { s, read } = await scoreboard(t);
  s.stop = 3;
  s.meter.armed = true;
  s.meter.meter = 1;
  marchingSheep(s, 0.6, -1);
  assert.equal(read()[0], 'KICK LEFT · WOODCHIPPER');
  assert.equal(read(568, 320)[0], 'LEFT · WOODCHIPPER');
  s.meter.weapon = 'nuke';
  assert.equal(read()[0], 'NEXT KICK · NUCLEAR OPTION');
  assert.equal(read(568, 320)[0], 'EITHER · NUCLEAR OPTION');
  s.meter.weapon = 'chipper';
  marchingSheep(s, 0.6, 1);
  assert.equal(read(390, 844)[0], 'NEXT KICK · WOODCHIPPER');
});

void test('an AUTO lane stays legible on a short phone and another target on that side costs no repaint', async (t) => {
  const { s, hud } = await scoreboard(t);
  s.stop = 5;
  s.meter.armed = true;
  s.meter.meter = 1;
  s.meter.weapon = 'jaws';
  marchingSheep(s, 0.65, 1);
  const short = standsLayout(568, 320);
  hud.update(s, short, 1 / 30);
  const gauge = hud.view.children.find((c) => c instanceof Gauge);
  if (!gauge) assert.fail('Missing AUTO gauge');
  const title = gauge.title;
  assert.equal(title.text, 'RIGHT · DENTAL PLAN');
  assert.ok(title.height * gauge.scale.y >= 15);
  const room = short.board.beforePause - short.board.weaponStart;
  assert.ok(title.width * gauge.scale.x <= room - 6);
  const redraw = t.mock.method(title, 'onViewUpdate');
  marchingSheep(s, 0.85, 1);
  for (let i = 0; i < 12; i++) {
    playButtons(s);
    hud.update(s, short, 1 / 120);
  }
  assert.equal(redraw.mock.callCount(), 0);
  assert.equal(title.tint, 0xfff2a8);
});

void test('a full Rage bank asks for contact before starting the nine-second show', async (t) => {
  const { s, read } = await scoreboard(t);
  s.meter.rage = 1;
  marchingSheep(s, 0.02, 1);
  assert.deepEqual(read(), ['AUTO · WOODCHIPPER', 'KICK!']);
  playButtons(s, 'R');
  assert.deepEqual(read(1280, 720), ['AUTO · WOODCHIPPER', 'RAMPAGE!']);
});

void test('a quiet Rampage asks for contact and restores the full title as soon as the kick lands', async (t) => {
  const { s, read } = await scoreboard(t);
  startRampage(s, 7);
  marchingSheep(s, 0.02, 1);
  marchingSheep(s, 6, -1);
  assert.deepEqual(read(), ['AUTO · WOODCHIPPER', 'KICK!']);
  playButtons(s, 'R');
  assert.deepEqual(read(1280, 720), ['AUTO · WOODCHIPPER', 'RAMPAGE!']);
  for (let i = 0; i < 241; i++) playButtons(s);
  assert.deepEqual(read(), ['AUTO · WOODCHIPPER', 'KICK!']);
});

void test('the live Maître Dead and Shitbeard gauges restore full names on a wide screen and fit again on rotation', async (t) => {
  const { s } = bossBout(19);
  const { read } = await scoreboard(t, s);
  const compact = ['THE MAÎTRE DEAD', 'SHITBEARD'];
  const wide = ['THE MAÎTRE DEAD', 'THE LATE COMMODORE SHITBEARD'];
  assert.deepEqual(read().slice(2), compact);
  assert.deepEqual(read(1280, 720).slice(2), wide);
  assert.deepEqual(read(568, 320).slice(2), compact);
});

void test('every live boss name on a 320px phone keeps the gauge height and leaves room for its rim', async (t) => {
  const { hud } = await scoreboard(t);
  const layout = standsLayout(320, 568);
  const names = hud.view.children.filter((c) => c instanceof Gauge).slice(2);
  for (let stop = 0; stop < 36; stop++) {
    const { s } = bossBout(stop);
    hud.update(s, layout, 1 / 60);
    const shown = names.filter((gauge) => gauge.visible);
    assert.equal(
      shown.length,
      s.enemies.filter((e) => e.kind === 'boss').length,
    );
    for (const gauge of shown) {
      const title = gauge.title;
      assert.ok(title.height * gauge.scale.y >= 17.99, title.text);
      assert.ok(
        title.width * gauge.scale.x <= layout.board.bout.flank - 6,
        title.text,
      );
    }
  }
});

void test('the fourth boss trades its name for double kicks on repeat through a phone turn', async (t) => {
  const { s, host } = bossBout(3);
  const { read } = await scoreboard(t, s);
  assert.equal(read()[2], 'HR GOOSE');
  bossLaunch(s, host);
  host.count = 20;
  assert.equal(read(568, 320)[2], 'KICKS ×2');
});

void test('the boss carries a readable damage strip through its entrance, a three-point wound and the last empty socket', async (t) => {
  const { s, host } = bossBout(1);
  const { hud } = await scoreboard(t, s);
  const phone = standsLayout(320, 568);
  hud.update(s, phone, 1 / 60);
  const jaw = hud.view.children.filter((c) => c instanceof Gauge)[2];
  assert.equal(jaw?.visible, true);
  const plates = jaw.getChildByLabel('armour');
  const crack = jaw.getChildByLabel('broken armour');
  assert.equal(plates?.scale.x, 1);
  assert.equal(crack?.visible, false);
  bossLaunch(s, host);
  wound(s, host, 3, 'kick', 'perfect');
  hud.update(s, phone, 1 / 60);
  assert.equal(plates.scale.x, 4 / 7);
  assert.equal(crack.visible, true);
  assert.equal(crack.scale.x, 1);
  const wide = standsLayout(1280, 720);
  for (let i = 0; i < 30; i++) stepOnce(s);
  hud.update(s, wide, 1 / 30);
  assert.ok(crack.scale.x < 1 && crack.scale.x > plates.scale.x);
  for (let i = 0; i < 40; i++) stepOnce(s);
  hud.update(s, wide, 1 / 60);
  assert.equal(crack.visible, false);
  wound(s, host, host.hp, 'kick', 'perfect');
  stepOnce(s);
  hud.update(s, phone, 1 / 30);
  assert.equal(plates.scale.x, 0);
  assert.equal(crack.scale.x, 4 / 7);
  assert.equal(jaw.visible, true);
  for (let i = 0; i < 72; i++) stepOnce(s);
  hud.update(s, phone, 1 / 30);
  assert.equal(jaw.visible, false);
});

void test('both bosses keep a one-kick goal through a whiff and phone turn until a return drops only its owner', async (t) => {
  const { s, host } = bossBout(24);
  const guest = s.enemies[1];
  if (!guest) assert.fail('missing partner');
  bossLaunch(s, guest);
  const { read, hud } = await scoreboard(t, s);
  const [lead, second] = read().slice(2);
  wound(s, host, host.hp, 'blast', 'good');
  const early = playButtons(s, 'L').find((e) => e.type === 'kick');
  assert.equal(early?.grade, 'whiff');
  assert.deepEqual(read().slice(2), ['1 KICK AWAY', second]);
  wound(s, guest, guest.hp, 'blast', 'good');
  assert.deepEqual(read(568, 320).slice(2), ['1 KICK AWAY', '1 KICK AWAY']);
  const room = standsLayout(568, 320).board.bout.flank;
  const bars = hud.view.children.filter((c) => c instanceof Gauge).slice(2);
  assert.equal(bars.length, 2);
  for (const [i, actor] of [host, guest].entries()) {
    const bar = bars[i];
    if (!bar) assert.fail('missing corner');
    assert.equal(Math.sign(bar.x - 284), actor.side);
    assert.ok(bar.title.width * bar.scale.x <= room - 6);
    assert.ok(bar.title.height * bar.scale.y >= 18);
  }
  for (let i = 0; i < 60; i++) playButtons(s);
  assert.equal(host.d, 250);
  assert.deepEqual(read().slice(2), ['1 KICK AWAY', '1 KICK AWAY']);
  const finish = playButtons(s, 'L').find(
    (e) => e.type === 'kill' && e.uid === host.uid,
  );
  assert.equal(finish?.type === 'kill' && finish.cause, 'return');
  assert.deepEqual(read().slice(2), [lead, '1 KICK AWAY']);
  wound(s, guest, 1, 'special', 'good');
  assert.deepEqual(read().slice(2), [lead, second]);
});
