import assert from 'node:assert/strict';
import test, { type TestContext } from 'node:test';
import { STEP } from '../../src/sim/tuning';
import { commandShow } from '../../src/sim/types/command';
import type { FootCode } from '../../src/sim/types/footwork';
import { ServiceShow } from '../../src/view/footwork/service/show';
import { FOOTWORK_PICTURES } from '../../src/view/footwork/pictures';
import { theatre } from '../support/theatre';
import { shaderCanvas } from '../support/shader-canvas';

async function service(t: TestContext) {
  shaderCanvas(t);
  const art = theatre(t, 1152, 864);
  await Promise.all(FOOTWORK_PICTURES.map((path) => art.load(path)));
  const show = new ServiceShow(art);
  t.after(() => show.view.destroy({ children: true, context: true }));
  const prop = (label: string) => {
    const part = show.view.getChildByLabel(label, true);
    if (!part) throw new Error('Missing ' + label);
    return part;
  };
  return { show, prop, art };
}

void test('all five sermons accept precisely their scored flock on both sides before the organ goes quiet', async (t) => {
  const { show, prop } = await service(t);
  const program: readonly [FootCode, string][] = [
    ['LRLRL.LL', 'pipe organ'],
    ['LRLRL.RR', 'upper plate'],
    ['LRLRL.LLR', 'baptismal font'],
    ['LRLRL.LRL', 'flaming crank'],
    ['LRLRL.RX', 'altar cloth'],
  ];
  let caught = 0;
  for (const [code, name] of program)
    for (const side of [-1, 1] as const) {
      show.start(code, side, true);
      let seat = 1;
      const { strikes, ticks } = commandShow(code);
      for (const beat of strikes) {
        assert.equal(show.draw(beat.tick * STEP, 320, 398), true);
        if (beat.count === 'all')
          assert.fail('A sermon cannot claim every guest');
        for (let j = 0; j < beat.count; j++) {
          const guest = prop('pew ' + seat++);
          const at = guest.getGlobalPosition();
          assert.equal(guest.visible, true);
          assert.ok(at.x > 0 && at.x < 320 && at.y > 100 && at.y < 398);
          caught++;
        }
      }
      const part = prop(name);
      assert.equal(part.visible, true);
      const pos = part.getGlobalPosition();
      assert.ok(pos.x >= -50 && pos.x <= 370);
      show.draw((ticks - 1) * STEP, 844, 390);
      show.draw((ticks - 1) * STEP, 320, 398);
      assert.deepEqual(part.getGlobalPosition(), pos);
      assert.equal(show.draw((ticks + 104) * STEP, 320, 398), false);
      assert.equal(part.visible, false);
    }
  assert.equal(caught, 46);
});

void test('the false teeth close around the same hinge and a skipped second note never invents a guest', async (t) => {
  const { show, prop, art } = await service(t);
  show.start('LRLRL.RR', -1);
  show.hit(411, 355, 72, art.actor('sheep'), 0);
  show.hit(422, 359, 82, art.actor('sheep'), 2);
  const draw = (tick: number) => show.draw(tick * STEP, 600, 475);
  draw(186);
  const high = prop('upper plate');
  const low = prop('lower plate');
  const open = high.rotation - low.rotation;
  draw(192);
  assert.deepEqual(high.getGlobalPosition(), low.getGlobalPosition());
  assert.ok(high.rotation - low.rotation < open - 0.25);
  assert.equal(prop('pew 2').visible, false);
  assert.equal(prop('pew 3').visible, true);
  assert.equal(prop('pew 4').visible, false);
});

void test('the possessed bicycle accelerates a separate crank and leaves the devil behind at the last strike', async (t) => {
  const { show, prop } = await service(t);
  show.start('LRLRL.LRL', 1, true);
  show.draw(55 * STEP, 640, 480);
  const wheel = prop('flaming crank');
  const start = wheel.rotation;
  show.draw(143 * STEP, 640, 480);
  assert.ok(Math.abs(wheel.rotation - start) > 6);
  show.draw(198 * STEP, 640, 480);
  const launch = prop('possessed rider').y;
  show.draw(226 * STEP, 640, 480);
  assert.ok(prop('possessed rider').y < launch - 100);
});

void test('the last supper throws away the cloth and leaves nothing but five pairs of trousers', async (t) => {
  const { show, prop } = await service(t);
  show.start('LRLRL.RX', -1, true);
  show.draw(187 * STEP, 390, 591);
  assert.equal(prop('trousers 1').visible, false);
  show.draw(256 * STEP, 390, 591);
  for (let i = 1; i <= 5; i++) {
    assert.equal(prop('trousers ' + i).visible, true);
    assert.equal(prop('pew ' + i).visible, false);
  }
  assert.equal(prop('altar cloth').visible, false);
});
