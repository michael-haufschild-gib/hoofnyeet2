import assert from 'node:assert/strict';
import test, { type TestContext } from 'node:test';
import { STEP } from '../../src/sim/tuning';
import { commandShow } from '../../src/sim/types/command';
import type { FootCode } from '../../src/sim/types/footwork';
import { CourtShow } from '../../src/view/footwork/court/show';
import { FOOTWORK_PICTURES } from '../../src/view/footwork/pictures';
import { theatre } from '../support/theatre';
import { shaderCanvas } from '../support/shader-canvas';

async function theatreCourt(t: TestContext) {
  shaderCanvas(t);
  const art = theatre(t, 1152, 864);
  await Promise.all(FOOTWORK_PICTURES.map((path) => art.load(path)));
  const show = new CourtShow(art);
  t.after(() => show.view.destroy({ children: true, context: true }));
  const part = (name: string) => {
    const prop = show.view.getChildByLabel(name, true);
    if (!prop) throw new Error('Lost ' + name);
    return prop;
  };
  return { show, art, part };
}

void test('the Boot of Justice hits the side of the real contact, flattens it and comes back with both kidneys', async (t) => {
  const { show, art, part } = await theatreCourt(t);
  for (const side of [-1, 1] as const) {
    show.start('LLRR.LLR', side);
    show.hit(300 + side * 159, 338, 65, art.actor('sheep'), 0);
    const draw = (tick: number) => show.draw(tick * STEP, 600, 475);
    draw(113);

    assert.equal(part('rubber sole').visible, true);
    assert.equal(part('kidney 1').visible, false);
    draw(174);
    const foot = part('justice boot');
    const before = foot.getBounds().bottom;
    draw(179);
    const body = part('defendant 1');
    const hit = body.getGlobalPosition();
    assert.equal(Math.round(hit.x), 300 + side * 159);
    assert.equal(Math.round(hit.y), 338);
    const shoe = foot.getBounds();
    assert.ok(shoe.bottom > before + 65);
    assert.ok(shoe.bottom > hit.y);
    assert.ok(shoe.left < hit.x && shoe.right > hit.x);
    draw(185);
    assert.ok(body.height < 17);
    assert.equal(part('red wake').visible, true);
    draw(246);

    for (const name of ['kidney 1', 'kidney 2']) {
      const gut = part(name);
      assert.equal(gut.visible, true);
      assert.ok(gut.y < part('rubber sole').y + 120);
    }
    assert.equal(draw(283), false);
    assert.equal(body.visible, false);
  }
});

void test('the court keeps every later seat free until that attack and changes the punchline in all five trials', async (t) => {
  const { show, part } = await theatreCourt(t);
  const cases: readonly [FootCode, string, number][] = [
    ['LLRR.LL', 'hoof tack', 168],
    ['LLRR.RR', 'entire bench', 176],
    ['LLRR.LLR', 'justice boot', 181],
    ['LLRR.LRL', 'wig 6', 174],
    ['LLRR.RX', 'false teeth', 188],
  ];
  for (const [code, name, frame] of cases) {
    show.start(code, -1, true);
    let place = 1;
    for (const strike of commandShow(code).strikes) {
      show.draw(strike.tick * STEP, 390, 591);
      if (strike.count === 'all')
        assert.fail('A single judge cannot empty the court');
      for (let j = 0; j < strike.count; j++) {
        const who = part('defendant ' + place++);
        const at = who.getGlobalPosition();
        assert.equal(who.visible, true);
        assert.ok(at.x > 0 && at.x < 390 && at.y > 0 && at.y < 591);
      }
    }
    show.draw(frame * STEP, 390, 591);
    const prop = part(name);
    assert.equal(prop.visible, true);
    const a = prop.getGlobalPosition();
    show.draw(frame * STEP, 844, 390);
    show.draw(frame * STEP, 390, 591);
    assert.deepEqual(prop.getGlobalPosition(), a);
    show.stop();
    assert.equal(prop.visible, false);
  }
});

void test('the loaded sock, tread and two kidneys stay attached through both turns of the Boot', async (t) => {
  const { show, part } = await theatreCourt(t);
  for (const side of [-1, 1] as const) {
    show.start('LLRR.LLR', side, true);
    const boot = part('justice boot');
    const sole = part('rubber sole');
    const sock = part('striped sock');
    let joined = 0;
    for (let tick = 46; tick <= 252; tick++) {
      show.draw(tick * STEP, 320, 499);
      if (boot.visible && sock.visible) {
        const ankle = boot.toGlobal({ x: -46, y: -95 });
        const toe = sock.toLocal(ankle);
        assert.ok(
          Math.abs(toe.x) <= 83 && toe.y >= -35 && toe.y <= 119,
          'sock ' + tick,
        );
      }
      if (!sole.visible) continue;
      if (boot.visible) {
        const bottom = boot.toGlobal({ x: 0, y: 114 });
        const plane = sole.toLocal(bottom);
        assert.ok(
          Math.abs(plane.y) <= 56 && Math.abs(plane.x) < 90,
          'sole ' + tick,
        );
        joined++;
      }
      for (const name of ['kidney 1', 'kidney 2']) {
        const kidney = part(name);
        if (!kidney.visible) continue;
        const onTread = sole.toLocal(kidney.getGlobalPosition());
        assert.ok(
          Math.abs(onTread.y) <= 56 && Math.abs(onTread.x) <= 116,
          name + ' at ' + tick,
        );
      }
    }
    assert.ok(joined >= 60);
  }
});
