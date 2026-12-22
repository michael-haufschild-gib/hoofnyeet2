import assert from 'node:assert/strict';
import test from 'node:test';
import { wound } from '../../src/sim/combat/blast';
import { createFury } from '../../src/sim/sim';
import { Milepost } from '../../src/view/arena/milepost';
import { Banner } from '../../src/view/banner';
import { BossGauge } from '../../src/view/controls/gauge';
import type { inkLabel } from '../../src/view/controls/keycap';
import { TapeView } from '../../src/view/tape';
import { bossBout, firstExchange } from '../combat/late-cast';
import { scoreboard, standsLayout } from '../controls/stand-fixture';
import { stepOnce } from '../support/fury-bot';
import { letteringCanvas } from '../support/lettering';

type Ink = ReturnType<typeof inkLabel>;

function watch(root: TapeView['view']) {
  const retired: string[] = [];
  function visit(parent: TapeView['view']) {
    for (const child of parent.children) {
      if (canvas(child)) child.on('unload', () => retired.push(child.text));
      else visit(child);
    }
  }
  visit(root);
  return retired;
}

function canvas(child: TapeView['view']): child is Ink {
  return 'renderPipeId' in child && child.renderPipeId === 'text';
}

void test('level 185 keeps both names through the last visible scar, then hands their canvases to the purse and retires it at the pick', async (t) => {
  const { s, host } = bossBout(184);
  const guest = s.enemies[1];
  if (!guest) assert.fail('missing Frostbite');
  firstExchange(s, guest);
  const { hud, read } = await scoreboard(t, s);
  read(1366, 1024);
  const plates = hud.view.children.filter((c) => c instanceof BossGauge);
  const names = plates.map((p) => p.title.text);
  assert.deepEqual(names, ['THE LUNAR BLENDER', 'THE LATE DOCTOR FROSTBITE']);
  const retired = watch(hud.view);
  for (const target of [host, guest])
    assert.equal(wound(s, target, target.hp, 'kick', 'perfect'), true);
  for (const event of stepOnce(s))
    if (event.type === 'kill' || event.type === 'coins') hud.purse.add(event);
  const draw = (ticks: number) => {
    for (let i = 0; i < ticks; i++) stepOnce(s);
    read(1366, 1024);
  };
  draw(20);
  assert.deepEqual(
    plates.map((p) => p.visible),
    [true, true],
  );
  assert.deepEqual(retired, []);
  draw(1);
  assert.deepEqual(retired, names);
  draw(87);
  assert.equal(hud.purse.visible, true);
  const receipt = hud.purse.children.filter(canvas).map((line) => line.text);
  assert.equal(s.tally.bosses, 2);
  assert.deepEqual(receipt, ['K.O.  +38,000', '+51']);
  read(390, 844);
  assert.deepEqual(retired, names);
  draw(306);
  assert.equal(s.phase, 'pick');
  assert.equal(hud.purse.visible, false);
  draw(0);
  assert.deepEqual(retired, [...names, ...receipt]);
});

void test('both trick hints survive broken combos and a lull, release once after the fight and return on a fresh tape', (t) => {
  letteringCanvas(t);
  const tape = new TapeView();
  t.after(() => tape.view.destroy({ children: true }));
  const retired = watch(tape.view);
  const { s } = bossBout(184);
  const layout = standsLayout(1366, 1024);
  const draw = () => tape.update(s, layout, 1 / 60);
  s.phase = 'wave';
  s.tape = [1, -1, 1];
  draw();
  s.tape = [];
  draw();
  s.phase = 'lull';
  draw();
  s.phase = 'boss';
  s.tape = [1, 1];
  draw();
  assert.deepEqual(retired, []);
  s.phase = 'clear';
  draw();
  draw();
  assert.deepEqual(retired, ['SCISSOR KICK', 'JACKHAMMER']);
  s.phase = 'wave';
  draw();
  assert.equal(tape.view.visible, true);
  assert.deepEqual(
    tape.view.children[1]?.children.filter(canvas).map((word) => word.text),
    ['JACKHAMMER'],
  );
});

void test('the old population and its crossed-out zero leave once with the post, even on a double clear', (t) => {
  letteringCanvas(t);
  const sign = new Milepost();
  t.after(() => sign.view.destroy({ children: true }));
  const retired = watch(sign.view);
  sign.clear();
  sign.raise('Egg Cup Nebula', 345, 150);
  sign.update(1, 240, standsLayout(390, 844));
  assert.deepEqual(retired, []);
  sign.clear();
  sign.clear();
  assert.deepEqual(retired, [
    'NOW LEAVING',
    'EGG CUP NEBULA',
    'POPULATION 345',
    '0',
  ]);
  sign.raise('The Egg Wash', 33, 120);
  assert.deepEqual(
    sign.view.children.filter(canvas).map((line) => line.text),
    ['NOW LEAVING', 'THE EGG WASH', 'POPULATION 33', '0'],
  );
});

void test('the opening two-line prompt releases its canvas once the first wave passes, even under a banner', (t) => {
  letteringCanvas(t);
  const banner = new Banner();
  t.after(() => banner.view.destroy({ children: true }));
  const retired = watch(banner.view);
  const s = createFury({ seed: 11, tutorial: 'hints' });
  s.phase = 'wave';
  const layout = standsLayout(1366, 1024);
  banner.update(s, layout, 0);
  banner.show({ title: 'SPLAT!' });
  banner.update(s, layout, 0);
  assert.deepEqual(retired, []);
  s.wave = 1;
  banner.update(s, layout, 0);
  banner.update(s, layout, 0);
  assert.deepEqual(retired, ['HOOF LEFT\nYEET RIGHT']);
});
