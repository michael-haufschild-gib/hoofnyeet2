import assert from 'node:assert/strict';
import test, { type TestContext } from 'node:test';
import { startRampage } from '../../src/sim/combat/slay';
import { Gauge } from '../../src/view/controls/gauge';
import { Hud } from '../../src/view/hud';
import { chargedWave, marchingSheep, playButtons } from '../combat/entrants';
import { bossBout, bossLaunch } from '../combat/late-cast';
import { letteringCanvas } from '../support/lettering';
import { theatre } from '../support/theatre';
import { standsLayout } from './stand-fixture';

async function scoreboard(t: TestContext, s = chargedWave()) {
  letteringCanvas(t);
  const art = theatre(t);
  await art.prepareCommon();
  const hud = new Hud(art);
  t.after(() => hud.view.destroy({ children: true }));
  const read = (width = 320, height = 568) => {
    hud.update(s, standsLayout(width, height), 1 / 60, false);
    return hud.view.children
      .filter((c) => c instanceof Gauge)
      .filter((c) => c.visible)
      .map((c) => c.title.text);
  };
  return { s, read, hud };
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
  assert.equal(hud.update(s, short, 1 / 30, true), true);
  assert.equal(hud.update(s, short, 1 / 30, true), false);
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
  assert.equal(hud.update(s, short, 1 / 30, false), false);
  assert.equal(read(390, 844)[0], 'NUKE BOTH!');
  const hit = playButtons(s, 'R');
  assert.equal(hit.find((event) => event.type === 'super')?.weapon, 'nuke');
  assert.equal(s.tally.bosses, 2);
  assert.equal(s.meter.armed, false);
  assert.equal(read()[0], 'AUTO · NUCLEAR OPTION');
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
