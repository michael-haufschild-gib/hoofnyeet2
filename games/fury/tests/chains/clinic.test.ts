import assert from 'node:assert/strict';
import test, { type TestContext } from 'node:test';
import { STEP } from '../../src/sim/tuning';
import { commandShow } from '../../src/sim/types/command';
import type { FootCode } from '../../src/sim/types/footwork';
import { ClinicShow } from '../../src/view/footwork/clinic/show';
import { actorPath } from '../../src/view/players/program';
import { shaderCanvas } from '../support/shader-canvas';
import { theatre } from '../support/theatre';

const scenes = [
  ['LLRLR.LL', 'pliers', 'pliers', 'pliers'],
  ['LLRLR.RR', 'gavel', 'gavel'],
  ['LLRLR.LLR', 'scanner', 'scanner', 'calf'],
  ['LLRLR.LRL', 'bedpan', 'bedpan', 'bedpan'],
  ['LLRLR.RX', 'right boot', 'left boot', 'left boot'],
] as const;

const sizes = [
  [320, 398, 296, 0.53],
  [568, 320, 235, 0.68],
  [390, 844, 596, 0.64],
  [1440, 720, 534, 1.51],
] as const;

async function room(t: TestContext) {
  shaderCanvas(t);
  const art = theatre(t, 896, 672);
  await art.load('/arcade/cast/stunt-clinic.webp');
  await art.load(actorPath('sheep'));
  const show = new ClinicShow(art);
  t.after(() => show.view.destroy({ children: true, context: true }));
  return { show, body: art.actor('sheep') };
}

function part(show: ClinicShow, name: string) {
  const found = show.view.getChildByLabel(name, true);
  if (!found) assert.fail('Missing ' + name);
  return found;
}

function tip(show: ClinicShow, name: string) {
  const tool = part(show, name);
  assert.equal(tool.visible, true, name);
  return name.endsWith('boot')
    ? tool.toGlobal({ x: 8, y: 42 })
    : tool.getGlobalPosition();
}

function near(
  point: { x: number; y: number },
  x: number,
  y: number,
  label: string,
) {
  const gap = Math.hypot(point.x - x, point.y - y);
  assert.ok(gap < 0.05, label + ' missed by ' + gap + 'px');
}

function* marks(code: FootCode, props: readonly string[]) {
  let first = 0;
  for (const [i, beat] of commandShow(code).strikes.entries()) {
    const prop = props[i];
    if (!prop || beat.count === 'all') assert.fail('Unexpected clinic score');
    yield { beat, i, prop, first };
    first += beat.count;
  }
}

function operate(
  { show, body }: Awaited<ReturnType<typeof room>>,
  code: FootCode,
  props: readonly string[],
) {
  let count = 0;
  for (const [w, h, ground, zoom] of sizes) {
    for (const side of [-1, 1] as const) {
      show.start(code, side);
      for (const { beat, i, prop, first } of marks(code, props)) {
        const dir = -side * (beat.side || -1);
        const x = w / 2 + dir * zoom * (104 + i * 35);
        const y = ground - zoom * (41 + i * 51);
        const lead = {
          strike: i,
          x: (x - w / 2) / zoom,
          y: (y - ground) / zoom,
          h: 83,
        };
        show.draw((beat.tick - 1) * STEP, w, h, { zoom, ground, lead });
        const ready = tip(show, prop);
        const gap = Math.hypot(x - ready.x, y - ready.y);
        assert.ok(gap < 8, prop + ' wind-up gap ' + gap);
        const label = 'contact ' + (first + 1);
        assert.equal(part(show, label).visible, false);
        assert.equal(show.hit(x, y, 83 * zoom, body, i), true);
        show.draw(beat.tick * STEP, w, h, { zoom, ground });
        near(tip(show, prop), x, y, prop + ' ' + beat.tick);
        near(tip(show, label), x, y, label);
        near(tip(show, 'guest ' + (first + 1)), x, y, label);
        const [rw, rh, rg, rz] = w > h ? sizes[0] : sizes[1];
        show.draw((beat.tick + 1) * STEP, rw, rh, { zoom: rz, ground: rg });
        near(
          tip(show, prop),
          rw / 2 + lead.x * rz,
          rg + lead.y * rz,
          prop + ' turn',
        );
        count++;
      }
    }
  }
  return count;
}

void test('the five Clinic tools meet every live mark on both sides and stay planted through rotation', async (t) => {
  const ward = await room(t);
  let total = 0;
  for (const [code, ...props] of scenes) total += operate(ward, code, props);
  assert.equal(total, 112);
});

void test('Practice gives every strike the same tool and the actual first sheep in its own group', async (t) => {
  const { show } = await room(t);
  for (const [code, ...props] of scenes) {
    show.start(code, -1, true);
    for (const { beat, prop, first } of marks(code, props)) {
      show.draw(beat.tick * STEP, 320, 512);
      const contact = tip(show, 'contact ' + (first + 1));
      assert.equal(part(show, 'guest ' + (first + 1)).visible, true);
      near(tip(show, prop), contact.x, contact.y, code);
    }
  }
});

void test('the clinic follows its tools off the pad-free floor on every empty swing', async (t) => {
  const { show } = await room(t);
  for (const [code, ...props] of scenes) {
    show.start(code, -1);
    const grid = { ground: 401, zoom: 0.54 };
    for (const { beat, prop } of marks(code, props)) {
      show.draw(beat.tick * STEP, 320, 625, grid);
      const at = tip(show, prop);
      assert.ok(Math.abs(at.y - grid.ground) < 0.01, code + ' ' + beat.tick);
      const travel = code === 'LLRLR.LL' && beat.tick === 48 ? 9 : 21;
      show.draw((beat.tick + travel) * STEP, 320, 625, grid);
      const after = tip(show, prop);
      assert.ok(after.y < at.y - 20, prop + ' recoil at ' + beat.tick);
    }
  }
});

void test('an empty clinic stage after a real show cannot drop awards, eject bodies or invent hits', async (t) => {
  const { show } = await room(t);
  for (const [code] of scenes) {
    const last = commandShow(code).ticks - 1;
    show.start(code, -1, true);
    show.draw((last + 34) * STEP, 568, 320);
    show.start(code, -1);
    for (let tick = 0; tick < last + 104; tick += 4) {
      show.draw(tick * STEP, 568, 320);
      for (const label of [
        'guest 1',
        'guest 2',
        'guest 3',
        'guest 4',
        'guest 5',
        'contact 1',
        'contact 2',
        'contact 3',
        'contact 4',
        'contact 5',
        'chip 1',
        'gold',
        'crack',
        'skeleton',
        'kidney 6',
      ])
        assert.equal(
          part(show, label).visible,
          false,
          code + ' ' + tick + ' ' + label,
        );
    }
  }
});

void test('a survivor under the final wrench or hammer keeps its body even if an earlier mark was extracted', async (t) => {
  const { show, body } = await room(t);
  for (const [code, artifact, tool, index] of [
    ['LLRLR.LL', 'skeleton', 'pliers', 2],
    ['LLRLR.RR', 'kidney 6', 'gavel', 1],
  ] as const) {
    show.start(code, -1);
    const x = code === 'LLRLR.LL' ? 83 : 237;
    const last = commandShow(code).ticks - 1;
    show.hit(x, 316, 39, body, 0);
    show.hit(x, 284, 64, undefined, index);
    show.draw(last * STEP, 320, 458);
    near(tip(show, tool), x, 284, code);
    assert.equal(part(show, 'contact 3').visible, true);
    show.draw((last + 31) * STEP, 320, 458);
    assert.equal(part(show, 'guest 1').visible, true);
    assert.equal(part(show, 'guest 3').visible, false);
    assert.equal(part(show, artifact).visible, false);
    assert.equal(part(show, 'chip 1').visible, false);
  }
});

void test('the right boot crushes a right-side finale mark and flings its passenger with the broken rail', async (t) => {
  const { show, body } = await room(t);
  show.start('LLRLR.RX', -1);
  show.hit(244, 308, 43, body, 2);
  show.draw(207 * STEP, 320, 495);
  near(tip(show, 'right boot'), 244, 308, 'sole');
  assert.equal(tip(show, 'rail right').y, 308);
  assert.equal(part(show, 'rail right').rotation, 0);
  show.draw(230 * STEP, 320, 495);
  const passenger = tip(show, 'guest 3');
  const rail = tip(show, 'rail right');
  assert.ok(rail.y < 275);
  assert.ok(
    Math.abs(
      Math.hypot(rail.x - passenger.x, rail.y - passenger.y) - (67 * 320) / 600,
    ) < 0.01,
  );
});

void test('the loaded pan hits the head pin before pins scatter or gold lands', async (t) => {
  const { show } = await room(t);
  show.start('LLRLR.LRL', 1, true);
  show.draw(207 * STEP, 390, 675);
  const pin = tip(show, 'pin 10');
  near(tip(show, 'bedpan'), pin.x, pin.y, 'head pin');
  assert.equal(part(show, 'gold').visible, false);
  show.draw(213 * STEP, 390, 675);
  assert.ok(Math.abs(part(show, 'pin 10').rotation) > 0.5);
  assert.equal(part(show, 'gold').visible, false);
  show.draw(228 * STEP, 390, 675);
  assert.equal(part(show, 'gold').visible, true);
});
