import assert from 'node:assert/strict';
import test, { type TestContext } from 'node:test';
import { STEP } from '../../src/sim/tuning';
import { commandShow, type CommandStrike } from '../../src/sim/types/command';
import type { FootCode } from '../../src/sim/types/footwork';
import { ClinicShow } from '../../src/view/footwork/clinic/show';
import { actorPath } from '../../src/view/players/program';
import { shaderCanvas } from '../support/shader-canvas';
import { theatre } from '../support/theatre';

const cases: readonly FootCode[] = [
  'LLRLR.LL',
  'LLRLR.RR',
  'LLRLR.LLR',
  'LLRLR.LRL',
  'LLRLR.RX',
];

async function clinic(t: TestContext) {
  shaderCanvas(t);
  const art = theatre(t, 1152, 864);
  await Promise.all([
    art.load('/arcade/cast/stunt-clinic.webp'),
    art.load(actorPath('sheep')),
  ]);
  const show = new ClinicShow(art);
  t.after(() => show.view.destroy({ children: true, context: true }));
  return { show, art };
}

function part(show: ClinicShow, name: string) {
  const node = show.view.getChildByLabel(name, true);
  if (!node) throw new Error('Missing clinic prop ' + name);
  return node;
}

function center(show: ClinicShow, name: string) {
  return part(show, name).getGlobalPosition();
}

function checkStrike(show: ClinicShow, blow: CommandStrike, first: number) {
  if (blow.count === 'all') throw new Error('Unexpected mass surgery');
  show.draw((blow.tick - 1) * STEP, 320, 480);
  const label = 'contact ' + (first + 1);
  assert.equal(part(show, label).visible, false);
  show.draw(blow.tick * STEP, 320, 480);
  for (let i = 1; i <= blow.count; i++) {
    const name = 'contact ' + (first + i);
    const { x, y } = center(show, name);
    assert.equal(part(show, name).visible, true);
    assert.ok(x > 0 && x < 320 && y > 0 && y < 480);
    if (blow.side) assert.equal(Math.sign(x - 160), blow.side);
  }
  return first + blow.count;
}

void test('clinic reuses the twelve illustrated cells and hands off all twenty-three practice contacts at their scored ticks', async (t) => {
  const { show, art } = await clinic(t);
  const labels = [
    'pliers',
    'tooth',
    'skeleton',
    'kidney 1',
    'surgeon',
    'gavel',
    'scanner',
    'cow',
    'bedpan',
    'pin 1',
    'heart',
    'hat',
  ];
  for (const [i, label] of labels.entries()) {
    const sprite = part(show, label);
    if (!('texture' in sprite)) throw new Error('Missing illustrated cell');
    assert.equal(sprite.texture, art.stuntProp('LLRLR', i));
  }
  let count = 0;
  for (const code of cases) {
    show.start(code, -1, true);
    const score = commandShow(code);
    let first = 0;
    for (const blow of score.strikes) first = checkStrike(show, blow, first);
    assert.equal(first, score.limit);
    count += first;
    assert.equal(show.draw((score.ticks + 108) * STEP, 568, 320), false);
  }
  assert.equal(count, 23);
});

void test('Root Canal pulls a single screaming tooth first and its attached skeleton out of the gum on the final wrench', async (t) => {
  const { show } = await clinic(t);
  show.start('LLRLR.LL', -1, true);
  show.draw(49 * STEP, 568, 320);
  assert.equal(part(show, 'skeleton').visible, false);
  const y = center(show, 'tooth').y;
  show.draw(125 * STEP, 568, 320);
  assert.ok(center(show, 'tooth').y < y);
  assert.equal(part(show, 'root').visible, true);
  show.draw(216 * STEP, 568, 320);
  assert.equal(part(show, 'skeleton').visible, true);
  assert.ok(part(show, 'skeleton').getBounds().width > 115);
  assert.ok(center(show, 'skeleton').y > center(show, 'tooth').y);
});

void test('the kidney auction sells its opening lot before the gavel leaves the surgeon and five more taped kidneys spray out', async (t) => {
  const { show } = await clinic(t);
  show.start('LLRLR.RR', 1, true);
  show.draw(64 * STEP, 390, 642);
  assert.equal(part(show, 'kidney 1').visible, true);
  assert.equal(part(show, 'kidney 6').visible, false);
  const before = center(show, 'gavel').x;
  show.draw(222 * STEP, 390, 642);
  assert.ok(Math.abs(center(show, 'gavel').x - before) > 54);
  for (let i = 1; i <= 6; i++)
    assert.equal(part(show, 'kidney ' + i).visible, true);
});

void test('the scan cracks its monitor and hatches a calf smaller than the original cow before the last pair arrives', async (t) => {
  const { show } = await clinic(t);
  show.start('LLRLR.LLR', -1, true);
  show.draw(81 * STEP, 390, 642);
  assert.equal(part(show, 'scanner').visible, true);
  assert.equal(part(show, 'calf').visible, false);
  show.draw(184 * STEP, 390, 642);
  assert.equal(part(show, 'calf').visible, true);
  assert.ok(
    part(show, 'calf').getBounds().height <
      part(show, 'cow').getBounds().height * 0.76,
  );
  assert.ok(center(show, 'calf').x > center(show, 'scanner').x);
});

void test('Bedpan Alley knocks all ten upright bone pins from their spots before awarding the gold medal', async (t) => {
  const { show } = await clinic(t);
  show.start('LLRLR.LRL', -1, true);
  const pins = Array.from({ length: 10 }, (_, i) =>
    part(show, 'pin ' + (i + 1)),
  );
  show.draw(188 * STEP, 568, 320);
  const spots = pins.map((pin) => pin.x);
  assert.equal(pins.filter((p) => p.visible && p.rotation === 0).length, 10);
  assert.equal(part(show, 'gold').visible, false);
  show.draw(234 * STEP, 568, 320);
  assert.equal(
    pins.filter((p, i) => p.x !== spots[i] && p.rotation !== 0).length,
    10,
  );
  assert.equal(part(show, 'gold').visible, true);
  assert.equal(part(show, 'bedpan').visible, true);
});

void test('Bedpan Alley keeps a miss out of the medals after Practice and awards a real survivor contact without conjuring a body', async (t) => {
  const { show } = await clinic(t);
  show.start('LLRLR.LRL', -1, true);
  show.draw(234 * STEP, 320, 398);
  assert.equal(part(show, 'gold').visible, true);

  show.start('LLRLR.LRL', -1);
  show.draw(234 * STEP, 320, 398);
  assert.equal(part(show, 'gold').visible, false);
  assert.equal(part(show, 'bedpan').visible, true);
  assert.equal(Math.abs(part(show, 'pin 1').rotation), 0);
  assert.equal(part(show, 'chip 1').visible, false);

  show.start('LLRLR.LRL', 1);
  show.hit(211, 289, 74, undefined, 0);
  show.draw(51 * STEP, 320, 398);
  assert.equal(part(show, 'contact 1').visible, true);
  assert.equal(part(show, 'guest 1').visible, false);
  assert.equal(part(show, 'gold').visible, false);
  show.draw(234 * STEP, 320, 398);
  assert.equal(part(show, 'gold').visible, true);
  assert.notEqual(part(show, 'pin 1').rotation, 0);
});

void test('Bedpan Alley scoops the first three opponents in front of the bowl at both banks without covering their impact stars', async (t) => {
  const { show, art } = await clinic(t);
  const pan = part(show, 'bedpan');
  const stage = pan.parent;
  if (!stage) throw new Error('Missing bowling lane');
  const body = art.actor('sheep');
  show.start('LLRLR.LRL', -1);
  for (const [i, x] of [114, 207, 273].entries()) {
    const first = i === 0;
    show.hit(x, 291, 44, body, first ? 0 : 1);
    show.draw((first ? 51 : 101) * STEP, 320, 398);
    for (const name of ['contact ', 'guest ']) {
      const node = part(show, name + (i + 1));
      assert.equal(node.visible, true);
      assert.ok(stage.getChildIndex(node) > stage.getChildIndex(pan));
      const at = node.getGlobalPosition();
      assert.ok(Math.abs(at.x - x) < 0.01 && Math.abs(at.y - 291) < 0.01);
    }
  }
});

void test('Bedpan Alley keeps all three scooped patients in frame on the run to the pins in both orientations', async (t) => {
  const { show } = await clinic(t);
  for (const [width, height, side] of [
    [320, 398, -1],
    [844, 390, 1],
  ] as const) {
    show.start('LLRLR.LRL', side, true);
    for (let tick = 123; tick < 191; tick += 4) {
      show.draw(tick * STEP, width, height);
      for (let i = 1; i <= 3; i++) {
        const bounds = part(show, 'guest ' + i).getBounds();
        assert.ok(bounds.minX >= 0 && bounds.maxX <= width);
        assert.ok(bounds.minY >= 0 && bounds.maxY <= height);
      }
    }
  }
});

void test('the surgeon stays in his saddle through a jump and breaks both rails, with room above the hat after rotation', async (t) => {
  const { show } = await clinic(t);
  show.start('LLRLR.RX', 1, true);
  show.draw(124 * STEP, 390, 657);
  const railX = center(show, 'rail left').x;
  show.draw(244 * STEP, 568, 320);
  const cap = center(show, 'hat'),
    rider = center(show, 'surgeon'),
    mount = center(show, 'heart');
  assert.ok(cap.y > 0 && cap.y < rider.y && rider.y < mount.y);
  assert.ok(Math.abs(rider.x - mount.x) < 51);
  assert.ok(part(show, 'rail left').rotation !== 0);
  assert.ok(part(show, 'rail right').rotation !== 0);
  show.draw(245 * STEP, 390, 657);
  assert.ok(Math.abs(center(show, 'rail left').x - railX) > 45);
  show.stop();
  assert.equal(show.view.visible, false);
});
