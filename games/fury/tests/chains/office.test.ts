import assert from 'node:assert/strict';
import test from 'node:test';
import { STEP } from '../../src/sim/tuning';
import { commandShow } from '../../src/sim/types/command';
import type { OfficeShow } from '../../src/view/footwork/office/show';
import { fitLayout } from '../../src/view/stage';
import { knockoutScreen } from '../interval/knockout';
import { officeStage, officeCommands, officeProp } from './office-stage';

type Act = (typeof officeCommands)[number];
const phone = { width: 320, height: 597, ground: 457, zoom: 0.54 };
const wide = { width: 864, height: 390, ground: 279, zoom: 0.82 };

function at(show: OfficeShow, name: string, x = 0, y = 0) {
  const p = officeProp(show, name);
  assert.equal(p.visible, true, name);
  return p.toGlobal({ x, y });
}

function error(
  show: OfficeShow,
  code: Act,
  strike: number,
  x: number,
  y: number,
) {
  const distance = (name: string, px: number, py: number) => {
    const p = at(show, name, px, py);
    return Math.hypot(x - p.x, y - p.y);
  };
  switch (code) {
    case 'LLXLL.LL':
      return Math.abs(distance('blade', 0, 0) - distanceToTeeth(show));
    case 'LLXLL.RR':
      return distance('receipt', -3, 80);
    case 'LLXLL.LLR':
      return strike ? distance('cloud', 0, 94) : distance('rack', 74, 78);
    case 'LLXLL.LRL':
      return distance('sandal', -102, -94);
    case 'LLXLL.RX':
      return distance('cursor', -109, -111);
  }
}

function distanceToTeeth(show: OfficeShow) {
  const a = at(show, 'blade');
  const b = at(show, 'blade', 132);
  return Math.hypot(a.x - b.x, a.y - b.y);
}

void test('office tools hit every actual lead in both directions and stay on target when the fight turns sideways', async (t) => {
  const { show, texture } = await officeStage(t, 224);
  const layouts = [phone, wide];
  for (const [w, h] of [
    [320, 480],
    [390, 844],
    [568, 320],
    [1280, 720],
  ] as const) {
    const stage = fitLayout(
      knockoutScreen(w, h),
      w === 1280 ? 'desktop' : 'mobile',
    );
    layouts.push({ ...stage, height: stage.play });
  }
  let contacts = 0;
  for (const side of [-1, 1] as const)
    for (const code of officeCommands) {
      show.start(code, side);
      for (const [i, beat] of commandShow(code).strikes.entries()) {
        const dx = (beat.side || side) * -side * (127 + 34 * i);
        const dy = -68 + 15 * i;
        const lead = { strike: i, x: dx, y: dy, h: side === 1 ? 136 : 55 };
        const x = phone.width / 2 + dx * phone.zoom;
        const y = phone.ground + dy * phone.zoom;
        show.draw((beat.tick - 1) * STEP, phone.width, phone.height, {
          ...phone,
          lead,
        });
        assert.ok(
          error(show, code, i, x, y) < 12,
          code + ' wind-up ' + beat.tick,
        );
        assert.equal(show.hit(x, y, lead.h * phone.zoom, texture, i), true);
        for (const grid of layouts) {
          show.draw(beat.tick * STEP, grid.width, grid.height, grid);
          const offset = error(
            show,
            code,
            i,
            grid.width / 2 + dx * grid.zoom,
            grid.ground + dy * grid.zoom,
          );
          assert.ok(
            offset < 0.01,
            code + ' at ' + beat.tick + ' missed by ' + offset,
          );
          contacts++;
        }
      }
    }
  assert.equal(contacts, 156);
});

void test('an empty office lane never issues notices, wraps a ghost, or sprays shards on a missed blow', async (t) => {
  const { show } = await officeStage(t, 224);
  for (const code of officeCommands) {
    show.start(code, -1);
    for (const { tick } of commandShow(code).strikes) {
      for (const delay of [0, 7, 39]) {
        show.draw((tick + delay) * STEP, phone.width, phone.height, phone);
        for (const part of show.view.children[0]?.children ?? [])
          if (
            /^(guest |contact |pink |band |bolt |offcut |eye$|tape$)/u.test(
              part.label,
            )
          )
            assert.equal(
              part.visible,
              false,
              code + ' at ' + tick + ' drew ' + part.label,
            );
      }
    }
  }
});

void test('office survivors keep their own exit while only a borrowed neighbour is issued paperwork', async (t) => {
  const { show, texture } = await officeStage(t, 224);
  show.start('LLXLL.LL', -1);
  show.hit(99, 431, 59, undefined, 1);
  show.hit(57, 417, 72, texture, 1);
  show.draw(129 * STEP, phone.width, phone.height, phone);
  assert.equal(officeProp(show, 'guest 2').visible, false);
  assert.equal(officeProp(show, 'pink 2').visible, false);
  const seal = at(show, 'pink 3', 21, 69);
  const hire = at(show, 'guest 3');
  assert.ok(Math.hypot(hire.x - seal.x, hire.y - seal.y) < 0.01);
  show.start('LLXLL.RR', -1);
  show.hit(98, 421, 64, undefined, 0);
  show.draw(93 * STEP, phone.width, phone.height, phone);
  assert.equal(officeProp(show, 'tape').visible, false);
  show.hit(223, 412, 66, undefined, 2);
  show.hit(267, 413, 69, texture, 2);
  show.draw(233 * STEP, phone.width, phone.height, phone);
  assert.equal(officeProp(show, 'guest 4').visible, false);
  assert.equal(officeProp(show, 'guest 5').visible, true);
  assert.equal(officeProp(show, 'band 7').visible, true);
  assert.equal(officeProp(show, 'eye').visible, true);
});

void test('the last Motherboard victim sticks to the returning sandal until a new command steals the stage', async (t) => {
  const { show, texture } = await officeStage(t, 224);
  for (const side of [-1, 1] as const) {
    show.start('LLXLL.LRL', side);
    show.hit(160 + side * 94, 408, 73, texture, 2);
    for (const tick of [213, 220, 231, 248]) {
      show.draw(tick * STEP, phone.width, phone.height, phone);
      const tip = at(show, 'sandal', -102, -94);
      const face = at(show, 'guest 4');
      assert.ok(Math.hypot(face.x - tip.x, face.y - tip.y) < 0.01);
    }
    show.start('LLXLL.RX', side);
    show.draw(103 * STEP, phone.width, phone.height, phone);
    const guest = officeProp(show, 'guest 4');
    assert.equal(guest.visible, false);
    assert.ok('texture' in guest && guest.texture !== texture);
    assert.equal(officeProp(show, 'sandal').visible, false);
  }
});

void test('CAPTCHA picks up all six individual live portraits and holds them in their own squares through the spring release', async (t) => {
  const { show, texture } = await officeStage(t, 224);
  show.start('LLXLL.RX', -1);
  const slots = [3, 6, 5, 9, 7, 1];
  for (const [i, x] of [225, 272, 53, 274, 102, 227].entries()) {
    assert.equal(show.hit(x, 424 + i, 65, texture, i < 2 ? 0 : 1), true);
  }
  for (const tick of [103, 127, 236, 241, 272, 303]) {
    show.draw(tick * STEP, phone.width, phone.height, phone);
    for (const [i, tile] of slots.entries()) {
      if (i > 1 && tick < 236) continue;
      const frame = at(show, 'tile ' + tile);
      const face = at(show, 'guest ' + (i + 1));
      assert.ok(Math.hypot(face.x - frame.x, face.y - frame.y) < 0.01);
    }
  }
});

void test('all five rehearsals keep prop and victim centres outside the kicking lane across portrait and wide layouts', async (t) => {
  const { show } = await officeStage(t, 224);
  const stage = show.view.children[0];
  if (!stage) assert.fail('Missing Office stage');
  for (const [width, height] of [
    [320, 597],
    [568, 320],
    [320, 398],
  ] as const) {
    const ground = height * (width < height ? 0.83 : 0.76);
    for (const code of officeCommands) {
      show.start(code, -1, true);
      const end = commandShow(code).ticks + 103;
      for (let tick = 0; tick < end; tick++) {
        show.draw(tick * STEP, width, height);
        const floor = (ground - stage.y) / stage.scale.y;
        for (const part of stage.children) {
          if (!part.visible) continue;
          if (Math.abs(part.x) < 70 && part.y > floor - 162)
            assert.fail(code + ' intruded at ' + tick + ' with ' + part.label);
        }
      }
    }
  }
});
