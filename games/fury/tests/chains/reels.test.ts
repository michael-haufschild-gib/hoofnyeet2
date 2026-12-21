import assert from 'node:assert/strict';
import test, { type TestContext } from 'node:test';
import { STEP } from '../../src/sim/tuning';
import { commandShow } from '../../src/sim/types/command';
import { CircusShow } from '../../src/view/footwork/circus/show';
import { STUNT_SHEETS } from '../../src/view/footwork/pictures';
import { VhsShow } from '../../src/view/footwork/vhs';
import { actorPath } from '../../src/view/players/program';
import { fitLayout } from '../../src/view/stage';
import { knockoutScreen } from '../interval/knockout';
import { theatre } from '../support/theatre';

const tickets = [
  'LLRRX.LL',
  'LLRRX.RR',
  'LLRRX.LLR',
  'LLRRX.LRL',
  'LLRRX.RX',
  'LLXRR.LL',
  'LLXRR.RR',
  'LLXRR.LLR',
  'LLXRR.LRL',
] as const;
type Ticket = (typeof tickets)[number];
type Reel = CircusShow | VhsShow;

async function projection(t: TestContext, cell = 224) {
  const art = theatre(t, cell * 4, cell * 3);
  for (const page of [
    STUNT_SHEETS.LLRRX,
    STUNT_SHEETS.LLXRR,
    actorPath('sheep'),
    '/arcade/cast/gunner.webp',
  ])
    await art.load(page);
  const circus = new CircusShow(art);
  const tape = new VhsShow(art);
  t.after(() => {
    for (const film of [circus, tape])
      film.view.destroy({ children: true, context: true });
  });
  return {
    body: art.actor('sheep'),
    show: (code: Ticket) => (code.startsWith('LLRRX') ? circus : tape),
  };
}

function joint(show: Reel, name: string, index = 0, dx = 0, dy = 0) {
  const part = show.view.getChildrenByLabel(name, true)[index];
  if (!part) assert.fail('Missing ' + name);
  assert.equal(part.visible, true, name + ' ' + index);
  return part.toGlobal({ x: dx, y: dy });
}

function endpoint(show: Reel, code: Ticket, i: number) {
  switch (code) {
    case 'LLRRX.LL':
      return i === 0
        ? joint(show, 'circus ball')
        : joint(show, 'screaming head', i === 1 ? 2 : 0);
    case 'LLRRX.RR':
      if (i === 0) return joint(show, 'clown glove', 1);
      return i === 1
        ? joint(show, 'loose end')
        : joint(show, 'rubber muzzle', 0, -91, -39);
    case 'LLRRX.LLR':
      return joint(show, i === 0 ? 'big top' : 'wax strip');
    case 'LLRRX.LRL':
      return i < 2
        ? joint(show, 'return knife')
        : joint(show, 'throwing knife', 1);
    case 'LLRRX.RX':
      return i < 2
        ? joint(show, 'cannonball', i)
        : joint(show, 'ringmaster', 0, -8, 130);
    case 'LLXRR.LL':
      return joint(show, 'tie knot');
    case 'LLXRR.RR':
      return joint(show, 'explosive drum', i);
    case 'LLXRR.LLR':
      return joint(show, 'clap stick', 0, 124, 28);
    case 'LLXRR.LRL':
      return joint(show, 'saw teeth');
  }
}

const halls = [
  { w: 320, h: 396, ground: 269, zoom: 0.54 },
  { w: 568, h: 320, ground: 220, zoom: 0.66 },
  { w: 390, h: 844, ground: 577, zoom: 0.68 },
  { w: 1440, h: 720, ground: 515, zoom: 1.47 },
] as const;

function projectionErrors(
  room: Awaited<ReturnType<typeof projection>>,
  code: Ticket,
  size: (typeof halls)[number],
  side: -1 | 1,
  errors: Set<string>,
) {
  const show = room.show(code);
  show.start(code, side);
  const { w, h, zoom, ground } = size;
  for (const [i, cue] of commandShow(code).strikes.entries()) {
    const lead = {
      strike: i,
      x: -side * (cue.side || 1) * (101 + 13 * i),
      y: -45 - i * 11,
      h: 74,
    };
    const x = w / 2 + lead.x * zoom;
    const y = ground + lead.y * zoom;
    show.draw((cue.tick - 1) * STEP, w, h, { zoom, ground, lead });
    const tip = endpoint(show, code, i);
    const gap = Math.hypot(tip.x - x, tip.y - y);
    if (gap > 10 * zoom) errors.add(code + ' ' + cue.tick + ' forecast');
    assert.equal(show.hit(x, y, 74 * zoom, room.body, i), true);
    const rotate = w < h ? halls[1] : halls[2];
    for (const screen of [size, rotate]) {
      show.draw(
        (cue.tick + (screen === size ? 0 : 2)) * STEP,
        screen.w,
        screen.h,
        screen,
      );
      const hit = endpoint(show, code, i);
      const dx = hit.x - screen.w / 2 - lead.x * screen.zoom;
      const dy = hit.y - screen.ground - lead.y * screen.zoom;
      if (Math.hypot(dx, dy) > 0.02) errors.add(code + ' ' + cue.tick + ' hit');
    }
  }
}

void test('all nine films aim at the next painted target and reach the actual hit after a turn', async (t) => {
  const room = await projection(t);
  const errors = new Set<string>();
  for (const code of tickets)
    for (const size of halls)
      for (const side of [-1, 1] as const)
        projectionErrors(room, code, size, side, errors);
  assert.deepEqual([...errors], []);
});

function exposed(node: Reel['view']): boolean {
  return node.visible && (!node.parent || exposed(node.parent));
}

void test('a missed act after a full rehearsal leaves no victims, gore, cuts or payouts', async (t) => {
  const room = await projection(t);
  const ghosts = new Set<string>();
  for (const code of tickets) {
    const film = room.show(code);
    const last = commandShow(code).ticks - 1;
    film.start(code, -1, true);
    film.draw((last + 6) * STEP, 320, 510);
    film.start(code, 1);
    const labels =
      /^(screaming head|gut knot|sausage link|wool tuft|summons|banknote|barrel blast|handprint|film contact|film extra|upper rushes|lower rushes|follow through|grip sparks)$/;
    const props = film.view.getChildrenByLabel(labels, true);
    for (let tick = 0; tick < last + 60; tick += 5) {
      film.draw(tick * STEP, 320, 510);
      for (const prop of props)
        if (exposed(prop)) ghosts.add(code + ' ' + prop.label);
    }
  }
  assert.deepEqual([...ghosts], []);
});

void test('the clown glove, sticky strip, blade and parachute take their own real passengers with them', async (t) => {
  const room = await projection(t);
  for (const [code, index, name, part] of [
    ['LLRRX.RR', 0, 'clown glove', 1],
    ['LLRRX.LLR', 1, 'wax strip', 0],
    ['LLRRX.LRL', 2, 'throwing knife', 1],
    ['LLRRX.RX', 2, 'parachute wig', 0],
  ] as const) {
    const show = room.show(code);
    const blow = commandShow(code).strikes[index];
    if (!blow) assert.fail('Missing ' + code);
    show.start(code, -1);
    const x = 160 + (blow.side || 1) * 84;
    assert.equal(show.hit(x, 391, 52, room.body, index), true);
    for (const dt of [0, 15, 23]) {
      show.draw((blow.tick + dt) * STEP, 320, 540);
      const guest = show.view
        .getChildrenByLabel('film extra', true)
        .filter(exposed);
      assert.equal(guest.length, 1);
      const actor = guest[0];
      if (!actor) assert.fail(code);
      if (!dt) {
        assert.ok(Math.hypot(actor.x - x, actor.y - 391) < 0.01);
      } else {
        const tool = joint(show, name, part);
        const distance = Math.hypot(actor.x - tool.x, actor.y - tool.y);
        assert.ok(
          Math.abs(distance - (31 * 320) / 520) < 0.01,
          name + ' dropped its passenger by ' + distance,
        );
      }
    }
  }
});

void test('the seal repeats the ball trick and the clown uses his other glove when neither can borrow a body', async (t) => {
  const room = await projection(t, 288);
  const show = room.show('LLRRX.LL');
  for (const [code, tick, name, index] of [
    ['LLRRX.LL', 151, 'circus ball', 0],
    ['LLRRX.RR', 119, 'clown glove', 0],
  ] as const) {
    show.start(code, 1);
    assert.equal(show.hit(106, 193, 65, undefined, 1), true);
    show.draw(tick * STEP, 568, 320);
    const pivot = joint(show, name, index);
    assert.ok(Math.hypot(pivot.x - 106, pivot.y - 193) < 0.01);
    assert.equal(
      show.view.getChildrenByLabel('film extra', true).filter(exposed).length,
      0,
    );
    assert.equal(
      show.view.getChildrenByLabel('film contact', true).filter(exposed).length,
      1,
    );
  }
});

void test('the empty lane takes every scheduled swing on the raised fighting floor', async (t) => {
  const room = await projection(t);
  const phone = halls[0];
  for (const code of tickets) {
    const show = room.show(code);
    show.start(code, -1);
    for (const [i, beat] of commandShow(code).strikes.entries()) {
      show.draw(beat.tick * STEP, phone.w, phone.h, phone);
      const mark = dryEnd(show, code, i);
      assert.ok(
        Math.abs(mark.y - phone.ground) < 0.02,
        code + ' ' + beat.tick + ' floor ' + mark.y,
      );
    }
  }
});

function dryEnd(show: Reel, code: Ticket, i: number) {
  if (code === 'LLRRX.LL') return joint(show, 'circus ball');
  if (code === 'LLRRX.RR' && i === 1) return joint(show, 'clown glove');
  return endpoint(show, code, i);
}

void test('Practice puts every leading edge on the staged flock and centres the lawyer on his whole group', async (t) => {
  const room = await projection(t, 288);
  for (const code of tickets) {
    const show = room.show(code);
    show.start(code, 1, true);
    for (const [i, beat] of commandShow(code).strikes.entries()) {
      show.draw(beat.tick * STEP, 320, 488);
      const marks = show.view
        .getChildrenByLabel('film contact', true)
        .filter(exposed);
      const aim = marks[0];
      if (!aim) assert.fail(code);
      const x =
        code === 'LLXRR.LL'
          ? marks.reduce((sum, m) => sum + m.x, 0) / marks.length
          : aim.x;
      const tip = endpoint(show, code, i);
      assert.ok(
        Math.hypot(tip.x - x, tip.y - aim.y) < 0.02,
        code + ' ' + beat.tick,
      );
    }
  }
});

void test('both flying knives lead with their points and the wheel turns six more blades outwards for the last strike', async (t) => {
  const room = await projection(t);
  const show = room.show('LLRRX.LRL');
  for (const side of [-1, 1] as const) {
    show.start('LLRRX.LRL', side, true);
    show.draw(67 * STEP, 320, 482);
    const pair = show.view.getChildrenByLabel('return knife', true);
    assert.equal(pair.length, 2);
    for (const blade of pair) {
      const hilt = blade.toGlobal({ x: -214, y: 0 });
      assert.ok((blade.x - hilt.x) * side > 20);
    }
    show.draw(215 * STEP, 320, 482);
    const hub = joint(show, 'knife wheel');
    const blades = show.view.getChildrenByLabel('throwing knife', true);
    assert.equal(blades.length, 6);
    for (const blade of blades) {
      const hilt = blade.toGlobal({ x: -214, y: 0 });
      const reach = Math.hypot(blade.x - hub.x, blade.y - hub.y);
      const socket = Math.hypot(hilt.x - hub.x, hilt.y - hub.y);
      assert.ok(reach > socket + 40);
    }
  }
});

void test('a changed victim overrides an obsolete forecast and a surviving hit leaves no split sheep or bloody print', async (t) => {
  const room = await projection(t);
  const show = room.show('LLXRR.LLR');
  const grid = {
    ground: 338,
    zoom: 0.55,
    lead: { strike: 1, x: -158, y: -124, h: 82 },
  };
  show.start('LLXRR.LLR', -1);
  show.draw(90 * STEP, 320, 460, grid);
  assert.equal(show.hit(21, 313, 94, undefined, 1), true);
  show.draw(91 * STEP, 320, 460, grid);
  const plane = endpoint(show, 'LLXRR.LLR', 1);
  assert.ok(Math.hypot(plane.x - 21, plane.y - 313) < 0.01);
  assert.equal(
    show.view.getChildrenByLabel('film contact', true).filter(exposed).length,
    1,
  );
  const features = show.view.getChildrenByLabel(
    /^(handprint|upper rushes|lower rushes)$/,
    true,
  );
  assert.equal(features.filter(exposed).length, 0);
});

const screens = [
  [320, 480],
  [390, 844],
  [568, 320],
  [844, 390],
] as const;
for (const [code, index, dx, label] of [
  ['LLXRR.LLR', 2, -70, 'handprint'],
  ['LLXRR.LRL', 3, -80, 'prom ewe'],
] as const) {
  void test(`the ${label} clears the phone controls and swings into full view on both sides after the last hit`, async (t) => {
    const room = await projection(t, 288);
    const show = room.show(code);
    const last = commandShow(code).ticks - 1;
    for (const [w, h] of screens) {
      const grid = fitLayout(knockoutScreen(w, h));
      const bottom = Math.min(grid.play, grid.pads.L.y);
      for (const side of [-1, 1] as const) {
        show.start(code, side);
        const x = grid.cx + dx * side * grid.zoom;
        const y = grid.ground - 31 * grid.zoom;
        for (let beat = 0; beat <= index; beat++)
          show.hit(x, y, 62 * grid.zoom, room.body, beat);
        const parts = show.view.getChildrenByLabel(label, true);
        assert.equal(parts.length, index === 2 ? 3 : 1);
        for (let dt = 0; dt <= 32; dt++) {
          show.draw((last + dt) * STEP, w, grid.play, grid);
          for (const part of parts) {
            assert.equal(exposed(part), true);
            const box = part.getBounds();
            const pose = label + ' ' + w + ' @' + dt;
            const away = (box.left + box.right) * 0.5 - grid.cx;
            assert.ok(box.bottom <= bottom, pose + ' beneath pads');
            assert.ok(box.left >= 0 && box.right <= w && box.top > 0, pose);
            if (dt >= 20) assert.ok(Math.abs(away) > 53 * grid.zoom, pose);
          }
        }
      }
    }
  });
}
