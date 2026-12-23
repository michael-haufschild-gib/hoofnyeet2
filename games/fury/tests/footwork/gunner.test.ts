import assert from 'node:assert/strict';
import { test, type TestContext } from 'node:test';
import { STEP } from '../../src/sim/tuning';
import { commandShow } from '../../src/sim/types/command';
import { GunnerShow } from '../../src/view/footwork/gunner';
import { actorPath } from '../../src/view/players/program';
import { ponyRing } from '../rigs/pony-ring';
import { theatre } from '../support/theatre';

const score = commandShow('LLXRR.RX');
async function matinee(t: TestContext) {
  const art = theatre(t, 1152, 864);
  await art.load('/arcade/cast/gunner.webp');
  await art.load(actorPath('sheep'));
  const show = new GunnerShow(art);
  t.after(() => show.dispose());
  const draw = (tick: number, w = 390, h = 531) => show.draw(tick * STEP, w, h);
  const find = (label: string) => {
    const part = show.view.getChildByLabel(label, true);
    if (!part) assert.fail('missing ' + label);
    return part;
  };
  const seen = (label: string) =>
    show.view.getChildrenByLabel(label, true).filter((x) => x.visible);
  return { show, draw, find, seen, art };
}

void test('six rehearsed shots recoil on the actual strike ticks and the last three fire upside down', async (t) => {
  const { show, draw, find, seen } = await matinee(t);
  show.start(-1, true);
  assert.deepEqual(
    score.strikes.map((z) => z.tick),
    [54, 70, 86, 159, 175, 191],
  );
  for (const [i, blow] of score.strikes.entries()) {
    draw(blow.tick - 1);
    assert.equal(seen('muzzle flash').length, 0);
    const gun = find('machine gun');
    const hand = gun.x;
    draw(blow.tick);
    assert.equal(seen('muzzle flash').length, 1);
    const [impact] = seen('bullet impact');
    if (!impact) assert.fail('no practice impact');
    assert.equal(impact.x < 195, i < 3);
    assert.equal(Math.cos(find('belt rider').rotation) < 0, i >= 3);
    draw(blow.tick + 2);
    assert.ok(gun.x < hand - 8);
  }
  assert.equal(draw(254), false);
  assert.equal(show.view.visible, false);
});

void test('a single late live contact leaves the other five lanes empty and strikes the exact supplied point', async (t) => {
  const { show, draw, seen, art } = await matinee(t);
  show.start(1);
  draw(86);
  assert.equal(seen('practice sheep').length, 0);
  assert.equal(seen('bullet impact').length, 0);
  show.hit(45, 309, 76, art.actor('sheep'), 4);
  draw(175);
  const marks = seen('bullet impact');
  assert.deepEqual(
    marks.map((p) => [p.x, p.y]),
    [[45, 309]],
  );
  draw(191);
  assert.equal(seen('bullet impact').length, 0);
  show.start(-1);
  draw(175);
  assert.equal(seen('bullet impact').length, 0);
});

void test('the moving barrel sends each hit from its own muzzle to the exact practice victim above Buttercup', async (t) => {
  const { show, draw, seen, find } = await matinee(t);
  const width = 848,
    height = 436;
  show.start(1, true);
  for (const blow of score.strikes) {
    draw(blow.tick, width, height);
    const gun = find('machine gun');
    const [line] = seen('bullet tracer');
    const [flash] = seen('muzzle flash');
    const [impact] = seen('bullet impact');
    if (!line || !flash || !impact) assert.fail('missing practice trajectory');
    const exit = show.view.toLocal({ x: 205, y: 0 }, gun);
    const point = show.view.toLocal({ x: 1, y: 0 }, line);
    assert.ok(Math.hypot(exit.x - flash.x, exit.y - flash.y) < 0.001);
    assert.ok(Math.hypot(exit.x - line.x, exit.y - line.y) < 0.001);
    assert.ok(Math.hypot(impact.x - point.x, impact.y - point.y) < 0.001);
    const eye = width * 0.5 + (47 * height) / 470;
    const y =
      exit.y + ((eye - exit.x) * (point.y - exit.y)) / (point.x - exit.x);
    assert.ok(y < height * 0.76 - (127 * height) / 470);
    const bore = show.view.toLocal(impact.position, show.view);
    const aligned = gun.toLocal(bore, show.view);
    assert.ok(Math.abs(aligned.y) < 0.01);
  }
});

void test('the hock catches exactly as the feed goes taut and the chain repeats after skipped frames or a resize', async (t) => {
  const { show, draw, seen, find } = await matinee(t);
  const held = () =>
    [...seen('spent casing'), ...seen('sling cartridge')].map((s) => [
      s.x,
      s.y,
      s.rotation,
    ]);
  show.start(-1, true);
  draw(120);
  const hook = find('hoof clasp');
  assert.equal(hook.x, 195 + (34 * 390) / 580);
  assert.equal(hook.y, 531 * 0.83 - (47 * 390) / 580);
  for (const strike of [159, 175, 191]) {
    draw(strike);
    assert.equal(hook.x, 195 + (34 * 390) / 580);
    assert.equal(hook.y, 531 * 0.83 - (47 * 390) / 580);
  }
  const before = held();
  draw(191, 1024, 488);
  draw(191);
  assert.deepEqual(held(), before);
  show.start(-1, true);
  draw(191);
  assert.deepEqual(held(), before);
  draw(218);
  assert.ok(hook.x < 120);
});

void test('a braced boot stays planted throughout three recoils before the rider is lifted', async (t) => {
  const { show, draw, seen } = await matinee(t);
  show.start(1, true);
  for (const tick of [43, 54, 56, 70, 86, 97]) {
    draw(tick, 760, 488);
    const boot = seen('combat boot')[1];
    if (!boot) assert.fail('missing near foot');
    const print = show.view.toLocal({ x: 83, y: 225 }, boot);
    assert.ok(Math.abs(print.y - 488 * 0.76) < 6);
  }
});

void test('the front sole and trailing toe stay on the skid through the volley, then clear it on takeoff', async (t) => {
  const { show, draw, seen, find } = await matinee(t);
  show.start(1, true);
  const floor = 488 * 0.76;
  const hip = find('belt rider');
  const trunks = find('tiger trunks');
  for (let tick = 37; tick <= 111; tick++) {
    draw(tick, 760, 488);
    const [front, rear] = seen('combat boot');
    const thigh = seen('tiger thigh')[1];
    if (!thigh || !front || !rear) assert.fail('missing a leg');
    assert.ok(hip.getChildIndex(thigh) > hip.getChildIndex(trunks));
    const heel = show.view.toLocal({ x: 20, y: 236 }, front);
    const toe = show.view.toLocal({ x: 96, y: 224 }, rear);
    for (const point of [heel, toe]) {
      assert.ok(point.y <= floor + 1, 'boot sank at ' + tick);
      if (tick <= 99) assert.ok(point.y > floor - 1, 'boot slipped at ' + tick);
      if (tick === 111) assert.ok(point.y < floor - 4, 'belt lost a foot');
    }
  }
});

void test('the vest shoulder stays under one arm outline and the hair remains attached to the turning head', async (t) => {
  const { show, draw, find, seen } = await matinee(t);
  show.start(1, true);
  const hair = find('blond mullet');
  const head = find('neck');
  const vest = find('pink vest');
  const shoulder = seen('bicep')[1];
  if (!shoulder) assert.fail('missing near arm');
  for (const tick of [19, 47, 56, 91, 116, 127, 154, 161, 194, 228]) {
    draw(tick, 760, 488);
    const root = head.toLocal({ x: 0, y: 0 }, hair);
    assert.ok(
      Math.hypot(root.x + 24, root.y + 46) < 0.001,
      'hair slipped at ' + tick,
    );
    // Outermost ink on the old shoulder must sit inside the moving deltoid.
    const edge = shoulder.toLocal({ x: -80.5, y: -70 }, vest);
    assert.ok(Math.hypot(edge.x, edge.y) < 72, 'double outline at ' + tick);
  }
});

void test('two hands stay at the trigger and foregrip during the entire airborne turnover', async (t) => {
  const { show, draw, seen, find } = await matinee(t);
  show.start(-1, true);
  for (const tick of [37, 54, 98, 115, 126, 138, 153, 159, 175, 191, 207]) {
    draw(tick, 848, 436);
    const gun = find('machine gun');
    const [guard, trigger] = seen('gun hand');
    if (!trigger || !guard) assert.fail('missing glove');
    const grasp = gun.toLocal({ x: 180, y: 0 }, guard);
    const fire = gun.toLocal({ x: 180, y: 0 }, trigger);
    assert.ok(Math.hypot(grasp.x - 141, grasp.y - 42) < 0.001);
    assert.ok(Math.hypot(fire.x - 10, fire.y - 26) < 0.001);
    assert.equal(seen('action face').length, 1);
  }
});

void test('a final unpictured live contact is preserved when frames skip straight to inversion', async (t) => {
  const { show, draw, seen } = await matinee(t);
  show.start(-1);
  show.hit(340, 387, 54, undefined, 5);
  draw(190);
  assert.equal(seen('bullet impact').length, 0);
  draw(192);
  assert.deepEqual(
    seen('bullet impact').map((s) => [s.x, s.y]),
    [[340, 387]],
  );
  assert.equal(seen('spent casing').length, 3);
  assert.equal(seen('contact echo').length, 0);
  show.start(1, true);
  draw(44);
  assert.equal(seen('practice sheep').length, 3);
  assert.equal(seen('spent casing').length, 0);
});

void test('turning the phone on the sixth shot moves the tracer, impact and borrowed face with the victim', async (t) => {
  const { show, draw, seen, art } = await matinee(t);
  show.start(-1);
  show.hit(340, 387, 54, art.actor('sheep'), 5);
  draw(192);
  const [echo] = seen('contact echo');
  const [line] = seen('bullet tracer');
  const [mark] = seen('bullet impact');
  if (!mark || !line || !echo) assert.fail('Missing sixth shot');
  const ratio = 323 / 470 / (390 / 580);
  const x = 829 / 2 + (340 - 195) * ratio;
  const y = 323 * 0.76 + (387 - 531 * 0.83) * ratio;
  draw(192, 829, 323);
  assert.ok(Math.hypot(mark.x - x, mark.y - y) < 0.001, String(mark.y));
  const tip = line.toGlobal({ x: 1, y: 0 });
  assert.ok(Math.hypot(tip.x - x, tip.y - y) < 0.001);
  assert.deepEqual([echo.x, echo.y], [mark.x, mark.y]);
  assert.ok(Math.abs(echo.height - 54 * ratio) < 0.001);
  draw(192);
  assert.deepEqual([mark.x, mark.y, echo.height], [340, 387, 54]);
});

void test('the six tracers follow the bore through the full recoil and clear the moving eye at both rehearsal sizes', async (t) => {
  const { state, pony } = ponyRing(t);
  const { show, draw, seen, find } = await matinee(t);
  const gun = find('machine gun');
  for (const [w, h] of [
    [305, 504],
    [829, 323],
  ] as const)
    for (const side of [-1, 1] as const) {
      show.start(side, true);
      const zoom = Math.min(w / (w < h ? 580 : 760), h / 470);
      const floor = h * (w < h ? 0.83 : 0.76);
      for (const hit of score.strikes) {
        for (let tick = hit.tick; tick < hit.tick + 7; tick++) {
          draw(tick, w, h);
          pony.perform({ code: 'LLXRR.RX', side }, tick * STEP);
          pony.update(state, tick * STEP, 0, zoom);
          const [line] = seen('bullet tracer');
          const eye = pony.eye;
          if (!line || !eye) assert.fail('missing tracer or eye');
          const target = show.view.toLocal({ x: 1, y: 0 }, line);
          const aim = gun.toLocal(target, show.view);
          assert.ok(Math.abs(aim.y) < 0.01 && aim.x > 205, 'bore at ' + tick);
          const k = (w / 2 + eye.x * zoom - line.x) / (target.x - line.x);
          const y = line.y + k * (target.y - line.y);
          assert.ok(y < floor + (eye.y - 26) * zoom, 'clearance at ' + tick);
        }
      }
    }
});

void test('the upturned feed leaves the raised face readable on a narrow stage', async (t) => {
  const { state, pony } = ponyRing(t);
  const { show, draw, seen } = await matinee(t);
  show.start(-1, true);
  const zoom = 305 / 580;
  for (let tick = 135; tick <= 196; tick++) {
    draw(tick, 305, 504);
    pony.perform({ code: 'LLXRR.RX', side: -1 }, tick * STEP);
    pony.update(state, tick * STEP, 0, zoom);
    const eye = pony.eye;
    if (!eye) assert.fail('missing raised face');
    const x = 152.5 + zoom * eye.x;
    const y = 504 * 0.83 + zoom * eye.y;
    const links = seen('sling cartridge');
    const gap = Math.min(...links.map((c) => Math.hypot(x - c.x, y - c.y)));
    assert.ok(gap > 18 * zoom, 'cartridge at ' + tick);
  }
});

void test('the tossed gunner folds the weapon to his shoulder when his last target passes behind him', async (t) => {
  const { show, draw, find } = await matinee(t);
  show.start(1, true);
  const gun = find('machine gun');
  for (const [w, h] of [
    [305, 504],
    [829, 323],
    [1300, 414],
  ] as const) {
    draw(196, w, h);
    for (let tick = 197; tick < 244; tick++) {
      const before = gun.rotation;
      draw(tick, w, h);
      assert.ok(Math.abs(gun.rotation - before) < 0.32, 'gun jump at ' + tick);
    }
  }
});
