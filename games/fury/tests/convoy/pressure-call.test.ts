import assert from 'node:assert/strict';
import test, { type TestContext } from 'node:test';
import { Banner } from '../../src/view/banner';
import type { Show } from '../../src/view/show';
import { directShow } from '../../src/view/showrunner';
import { bossBout } from '../combat/late-cast';
import { standsLayout } from '../controls/stand-fixture';
import { letteringCanvas, posterLines } from '../support/lettering';
import { pressStage } from './press-stage';

function boards(t: TestContext) {
  letteringCanvas(t);
  const banner = new Banner();
  const { s } = bossBout(39);
  const show = { banner, cues: { play() {} } } as unknown as Show;
  t.after(() => banner.view.destroy({ children: true }));
  const read = (dt: number, landscape = false) => {
    const layout = landscape ? standsLayout(568, 320) : standsLayout(320, 568);
    banner.update(s, layout, dt);
    return posterLines(banner.view.children)
      .filter((line) => line.alpha > 0.1)
      .map((line) => line.text.replaceAll('\n', ' '));
  };
  const spill = () => directShow(show, s, { type: 'rampart', stage: 'spill' });
  const auto = () =>
    banner.show({ title: 'WOODCHIPPER', move: 'auto', span: 1.5 });
  const earned = () =>
    banner.show({
      move: 'command',
      title: 'BENCH PRESS',
      sub: 'FEEL THE BURN',
      span: 1.36,
    });
  return { banner, read, spill, auto, earned, s };
}

void test('spilled panels announce the counter over AUTO in either order and release it before the next pitch', (t) => {
  const { read, spill, auto } = boards(t);
  for (const first of [true, false]) {
    if (first) auto();
    spill();
    if (!first) auto();
    assert.equal(read(0.1)[0], 'INCOMING!');
    auto();
    assert.equal(read(0.4, true)[0], 'INCOMING!');
    assert.deepEqual(read(0.45), []);
    auto();
    assert.deepEqual(read(0.16), ['WOODCHIPPER']);
  }
});

void test('the first squeeze lets a command finish its punchline then calls for both heels before contact', (t) => {
  const { banner, read, earned, auto, s } = boards(t);
  const stage = pressStage(t);
  const cue = stage.cards[0];
  if (!cue) assert.fail('missing press call');
  s.duel = stage.s.duel;
  earned();
  assert.deepEqual(read(0.26), ['BENCH PRESS', 'FEEL THE BURN']);
  banner.show(cue);
  assert.deepEqual(read(0.31), ['BENCH PRESS', 'FEEL THE BURN']);
  auto();
  read(0.28, true);
  auto();
  assert.deepEqual(read(0.11, true), ['MEAT PRESS!', 'KICK BOTH SIDES']);
});

void test('a second performance still takes the stage and a deferred warning cannot cross the knockout', (t) => {
  const { banner, read, earned, spill, s } = boards(t);
  spill();
  earned();
  assert.deepEqual(read(0.12), ['BENCH PRESS', 'FEEL THE BURN']);
  spill();
  s.phase = 'clear';
  assert.deepEqual(read(1.6), []);
  banner.show({ title: 'NEXT', span: 0.5 });
  assert.deepEqual(read(0.25), ['NEXT']);
  assert.deepEqual(read(0.4), []);
});

void test('a full command landing on the very first squeeze leads with the joke and hands back the warning', (t) => {
  const { banner, earned, read } = boards(t);
  const cue = pressStage(t, 52).cards[0];
  if (!cue) assert.fail('no second press');
  banner.show(cue);
  assert.deepEqual(read(1 / 120), []);
  earned();
  assert.deepEqual(read(0.12), ['BENCH PRESS', 'FEEL THE BURN']);
  assert.deepEqual(read(0.51), ['BENCH PRESS', 'FEEL THE BURN']);
  read(0.25);
  assert.deepEqual(read(0.16), ['MEAT PRESS!', 'KICK BOTH SIDES']);
});
