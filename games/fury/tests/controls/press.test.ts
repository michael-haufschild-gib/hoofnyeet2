import assert from 'node:assert/strict';
import test, { type TestContext } from 'node:test';
import { random, Runner } from '../../../../packages/core/src/index';
import { ManualClock } from '../../../../packages/testkit/src/index';
import { furySim } from '../../src/sim/def';
import { STEP } from '../../src/sim/tuning';
import { Litter } from '../../src/view/arena/litter';
import { FuryArt } from '../../src/view/art';
import { CastView } from '../../src/view/cast';
import { Pads } from '../../src/view/pads';
import { fitLayout } from '../../src/view/stage';
import { lessonWave, marchingSheep } from '../combat/entrants';
import { letteringCanvas } from '../support/lettering';

function keyboard(t: TestContext) {
  letteringCanvas(t);
  const art = new FuryArt();
  const actors = new Litter().view;
  const floor = new Litter().view;
  const cast = new CastView(actors, floor, art);
  const pads = new Pads(art, random(11));
  t.after(() => {
    pads.view.destroy({ children: true });
    pads.marks.destroy();
    cast.clear();
    actors.destroy({ children: true });
    floor.destroy({ children: true });
    art.dispose();
  });
  const layout = fitLayout({
    width: 320,
    height: 568,
    dpr: 2,
    safe: { top: 0, right: 0, bottom: 0, left: 0 },
  });
  const s = lessonWave(20);
  const clock = new ManualClock(1000);
  const runner = new Runner(furySim, s, { clock, stall: 'play-on' });
  const launches: number[] = [];
  function draw(ms: number) {
    clock.ms = ms;
    const { stepped } = runner.frame((tick, events) => {
      for (const e of events)
        if (e.type === 'special' && e.stage === 'fire') launches.push(tick);
    });
    pads.update(s, layout, cast, stepped * STEP, runner.preview);
    const { x, y } = layout.pads.S;
    const face = pads.view.children
      .find((key) => key.x === x && key.y === y)
      ?.children.at(-1);
    if (!face) throw new Error('Missing SPECIAL key');
    return face.y;
  }
  return { s, runner, launches, draw, pads };
}

void test('two SPECIAL presses in one chord bottom the key before tick one and spend only once', (t) => {
  const { s, runner, launches, draw } = keyboard(t);
  marchingSheep(s, 0, 1);
  marchingSheep(s, 10, -1);
  runner.input('L', 1001);
  runner.input('S', 1002);
  runner.input('S', 1003);
  assert.equal(draw(1001), 0);
  const down = draw(1004);
  assert.ok(down > 0);
  assert.equal(draw(1007), down);
  assert.equal(s.step, 0);
  assert.deepEqual(launches, []);
  assert.equal(s.tally.lastSpecial, undefined);
  assert.equal(draw(1010), down);
  assert.deepEqual(s.tally.lastSpecial, { atHit: 20, uses: 1 });
  const up = draw(1019);
  assert.ok(up > 0 && up < down);
  for (let ms = 1025; ms <= 1150; ms += 5) draw(ms);
  runner.input('S', 1151);
  assert.equal(draw(1152), 0);
  assert.deepEqual(runner.preview, ['S']);
  assert.equal(draw(1161), 0);
  assert.deepEqual(launches, [1]);
});

void test('a stored SPECIAL stays up without opposition, during a refund lock and while choosing perks', (t) => {
  const { s, runner, draw } = keyboard(t);
  runner.input('S', 1001);
  assert.equal(draw(1002), 0);
  marchingSheep(s, 1, -1);
  s.meter.refund = 'banked';
  assert.equal(draw(1003), 0);
  delete s.meter.refund;
  s.tally.hits = 19;
  assert.equal(draw(1004), 0);
  s.tally.hits = 20;
  s.phase = 'pick';
  assert.equal(draw(1005), 0);
  assert.deepEqual(runner.preview, ['S']);
});

void test('pausing during the SPECIAL preview drops the press and releases the spring until a fresh tap', (t) => {
  const { s, runner, launches, draw } = keyboard(t);
  marchingSheep(s, 10, -1);
  runner.input('S', 1001);
  const down = draw(1003);
  assert.ok(down > 0);
  runner.pause('user');
  runner.input('S', 1120);
  assert.equal(draw(1450), 0);
  runner.resume();
  assert.equal(draw(1451), 0);
  assert.equal(runner.dropped, 2);
  assert.deepEqual(launches, []);
  runner.input('S', 1452);
  assert.equal(draw(1453), down);
  assert.equal(draw(1460), down);
  assert.deepEqual(launches, [1]);
});

void test('a single visible target lights just its pad for Dental Plan and both for a nuke', (t) => {
  const { s, draw, pads } = keyboard(t);
  const colors = () =>
    pads.view.children.slice(0, 2).map((pad) => {
      const text = pad.children.at(-1)?.children.at(-1);
      return text?.tint;
    });
  s.stop = 5;
  s.meter.armed = true;
  s.meter.meter = 1;
  s.meter.weapon = 'jaws';
  marchingSheep(s, 2.2, 1);
  draw(1001);
  assert.deepEqual(colors(), [0xffffff, 0xffffff]);
  marchingSheep(s, 0.3, -1);
  draw(1002);
  assert.deepEqual(colors(), [0xfff3a0, 0xffffff]);
  s.meter.weapon = 'nuke';
  draw(1003);
  assert.deepEqual(colors(), [0xfff3a0, 0xfff3a0]);
  s.phase = 'lull';
  draw(1004);
  assert.deepEqual(colors(), [0xffffff, 0xffffff]);
});

void test('a physical S then POWER depresses both springs through the overlap without launching a stored weapon', (t) => {
  const { runner, s, draw, pads, launches } = keyboard(t);
  marchingSheep(s, 75, 1);
  runner.input('sDown', 1002);
  const down = draw(1004);
  assert.ok(down > 0);
  assert.equal(draw(1010), down);
  runner.input({ key: 'P', held: 'S' }, 1013);
  draw(1015);
  const button = pads.view.children
    .find((key) => key.label === 'power key')
    ?.children.at(-1);
  if (!button) assert.fail('Missing POWER key');
  assert.ok(button.y > 0);
  draw(1027);
  assert.ok(button.y > 0);
  runner.input('sUp', 1029);
  draw(1160);
  assert.equal(button.y, 0);
  assert.equal(s.tally.hits, 20);
  assert.equal(s.meter.special, undefined);
  assert.equal(s.tally.lastSpecial, undefined);
  assert.deepEqual(launches, []);
});
