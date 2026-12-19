import assert from 'node:assert/strict';
import test, { type TestContext } from 'node:test';
import { startRampage } from '../../src/sim/combat/slay';
import { Gauge } from '../../src/view/controls/gauge';
import { Hud } from '../../src/view/hud';
import { chargedWave, marchingSheep, playButtons } from '../combat/entrants';
import { letteringCanvas } from '../support/lettering';
import { theatre } from '../support/theatre';
import { standsLayout } from './stand-fixture';

async function scoreboard(t: TestContext) {
  letteringCanvas(t);
  const art = theatre(t);
  await art.prepareCommon();
  const hud = new Hud(art);
  t.after(() => hud.view.destroy({ children: true }));
  const s = chargedWave();
  const read = (width = 320, height = 568) => {
    hud.update(s, standsLayout(width, height), 1 / 60, false);
    return hud.view.children
      .filter((c) => c instanceof Gauge)
      .filter((c) => c.visible)
      .map((c) => c.title.text);
  };
  return { s, read };
}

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
