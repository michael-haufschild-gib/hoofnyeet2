import assert from 'node:assert/strict';
import test from 'node:test';
import { Litter } from '../../src/view/arena/litter';
import { pictureOf } from '../../src/view/gear/acts';
import { createFury } from '../../src/sim/sim';
import { standardRoute } from '../../src/sim/content/realms';
import { venueAt } from '../../src/sim/content/venues';
import { BeltGravity } from '../../src/view/controls/gravity';
import { SafetySign } from '../../src/view/arena/sign';
import { Evidence } from '../../src/view/arena/evidence';
import { Placards } from '../../src/view/arena/placards';
import { Flyby } from '../../src/view/arena/flyby';
import { BANNER_PILOT } from '../../src/view/players/program';
import { CombatInk } from '../../src/view/fx/combat-ink';
import { brokenPose } from '../../src/view/headliners/finish';
import { fitLayout } from '../../src/view/stage';
import { letteringCanvas } from '../support/lettering';
import { bossBout } from '../combat/late-cast';
import { rehearseOpening } from '../headliners/rehearsal';
import { toScreen, toUnit } from '../../src/view/show';
import { knockoutStage, knockoutScreen } from '../interval/knockout';

void test('a Yolk Belt ceiling keeps both banks, fighters, shadows, beams and debris on one contact without reversing either button', async (t) => {
  const { stage } = await knockoutStage(t, false);
  const {
    layout,
    world,
    overhead,
    actors,
    back,
    floor,
    terrain,
    decor,
    fx,
    labels,
  } = stage;
  layout.roof = 96;
  const { roof } = layout;
  overhead.addChild(new Litter().view);
  stage.frame(0, 0);
  const { zoom, cx, ground, height } = layout;
  assert.equal(world.y, roof);
  assert.equal(world.scale.y, -zoom);
  assert.equal(stage.scenery.view.y, roof + ground);
  assert.equal(stage.air.scale.y, -1);
  assert.equal(labels.getGlobalTransform().d, 1);
  assert.equal(stage.screen.getGlobalTransform().a, 1);
  for (const x of [-127, 127]) {
    const y = -80;
    const hit = toScreen(layout, x, y);
    assert.deepEqual(hit, { x: cx + x * zoom, y: roof - y * zoom });
    assert.equal(toUnit(layout, x, y).y, hit.y / height);
    for (const layer of [actors, back, floor, terrain, decor, fx, overhead]) {
      const p = layer.toGlobal({ x, y });
      assert.equal(p.x, hit.x);
      assert.equal(p.y, hit.y);
    }
  }
  stage.zoomPunch(0.8);
  stage.shake(1);
  stage.frame(0.038, 0);
  const heel = actors.toGlobal({ x: -86, y: -32 });
  for (const layer of [floor, decor, back, fx, overhead])
    assert.deepEqual(layer.toGlobal({ x: -86, y: -32 }), heel);
});

void test('the first Yolk Belt boss follows its venue on a shuffled bill but leaves a final clock and overtime upright', () => {
  const { s, host } = bossBout(28);
  assert.equal(host.actor, 'ray');
  const layout = fitLayout(knockoutScreen(320, 568));
  const gravity = new BeltGravity('full');
  const read = (stop: number, route = standardRoute()) => {
    gravity.place(layout, { ...s, route, stop });
    return layout.roof > 0;
  };
  assert.deepEqual(
    [read(27), read(28), read(29), read(52), read(76)],
    [false, true, false, false, false],
  );
  const shuffled = standardRoute();
  shuffled[4] = 'farm';
  shuffled[0] = 'moon';
  assert.deepEqual([read(24, shuffled), read(28, shuffled)], [true, false]);
  shuffled[11] = 'moon';
  assert.equal(venueAt(shuffled, 35).level, 29);
  assert.equal(read(35, shuffled), false);
  gravity.place(layout, { ...s, phase: 'wave' });
  assert.equal(layout.roof, 0);
});

void test('a held ceiling remembers the same partial lift across death and rotation while Again installs an upright stage', async (t) => {
  const { stage } = await knockoutStage(t, false);
  const { s } = bossBout(28);
  const gravity = new BeltGravity('full');
  const place = () => {
    gravity.place(stage.layout, s);
    stage.frame(0, 0);
    return stage.world.y;
  };
  const first = place();
  s.time = s.since + 0.21;
  const mid = place();
  assert.ok(first - mid > 10);
  assert.equal(place(), mid);
  const wide = knockoutScreen(844, 390);
  wide.safe.left = 44;
  wide.safe.bottom = 21;
  stage.resize(wide);
  const across = place();
  assert.ok(across > stage.layout.board.bottom);
  assert.ok(across < stage.layout.pads.L.y - 200 * stage.layout.zoom);
  s.phase = 'dead';
  s.since = s.time;
  assert.equal(place(), across);
  stage.resize(knockoutScreen(320, 568));
  assert.equal(place(), mid);
  const fresh = createFury({ seed: s.seed });
  gravity.place(stage.layout, fresh);
  stage.frame(0, 0);
  assert.deepEqual(
    [stage.world.y, stage.air.y, stage.scenery.view.scale.y],
    [stage.layout.ground, 0, 1],
  );
  assert.equal(stage.world.scale.y, stage.layout.zoom);
});

void test('reduced motion cuts once and both title rows leave the inverted guns room above the buttons', () => {
  const { s } = bossBout(28);
  const gravity = new BeltGravity('reduced');
  const sizes = [
    [320, 568],
    [390, 844],
    [568, 375],
    [844, 390],
    [950, 740],
    [1280, 720],
  ] as const;
  for (const [w, h] of sizes) {
    const view = knockoutScreen(w, h);
    const layout = fitLayout(view);
    const { board, pads, play, zoom, ground } = layout;
    const upright = layout.sky;
    gravity.place(layout, s);
    const y = layout.roof;
    const { bout, ring, opening } = layout.sky;
    assert.ok(y > board.bottom);
    assert.ok(y + ground >= play);
    assert.ok(y + 205 * zoom < Math.min(play, pads.L.y));
    for (const area of [bout, ring, opening]) {
      assert.ok(area.top < area.bottom);
      assert.ok(area.bottom <= y - 8 * zoom || area.top > y + 250 * zoom);
    }
    for (const dt of [0.08, 0.22, 0.39, 0.61, 1.02]) {
      gravity.place(layout, { ...s, time: s.since + dt });
      assert.equal(layout.roof, y);
    }
    gravity.place(layout, { ...s, phase: 'pick' });
    assert.equal(layout.roof, 0);
    assert.deepEqual(layout.sky, upright);
    assert.deepEqual(layout.pads, fitLayout(view).pads);
  }
});

void test('the last boss punches through the belt before the set turns back behind the unbroken knockout paper', async (t) => {
  const { stage, paper } = await knockoutStage(t, false);
  const { s, e, body, play, player } = rehearseOpening(t)(
    28,
    40,
    stage.layout.span,
  );
  const gravity = new BeltGravity('full');
  s.time = s.since + 1;
  gravity.place(stage.layout, s);
  stage.frame(0, 0);
  play(1);
  stage.actors.addChild(body);
  const rawY = body.y;
  stage.closeUp(body.x, body.y, s.stop);
  s.phase = 'clear';
  s.since = s.time;
  player.hit(s.time, 'hoof');
  const { roof } = stage.layout;
  assert.ok(body.getGlobalPosition().y > roof);
  s.time += 0.49;
  gravity.place(stage.layout, s);
  stage.frame(0.49, 0);
  brokenPose(player, s.since, e.side, 1, stage.layout);
  assert.ok(body.y > rawY + 30);
  assert.ok(body.getGlobalPosition().y < roof);
  assert.equal(stage.scene.visible, false);
  s.time += 0.1;
  gravity.place(stage.layout, s);
  stage.frame(0.1, 0);
  assert.deepEqual(
    [
      stage.layout.roof,
      stage.world.scale.y > 0,
      stage.scene.visible,
      paper.visible,
    ],
    [0, true, false, true],
  );
  stage.frame(0.68, 0);
  assert.deepEqual(
    [stage.scene.visible, paper.visible, stage.air.scale.y],
    [true, false, 1],
  );
});

function readType(node: Litter['view']): number {
  let count = 0;
  if ('text' in node) {
    const m = node.getGlobalTransform();
    assert.ok(m.a * m.d > m.b * m.c);
    count++;
  }
  for (const child of node.children) count += readType(child);
  return count;
}

void test('the ceiling leaves the safety board, fan protest, evidence tag and pelican advert readable on both sides of the turn', async (t) => {
  letteringCanvas(t);
  const { stage, art } = await knockoutStage(t, false);
  await art.load(BANNER_PILOT);
  const pilot = new Flyby(art, () => 0.3);
  const sign = new SafetySign();
  const flags = new Placards();
  const tag = new Evidence();
  const fan = pictureOf(art.get(BANNER_PILOT), 42);
  t.after(() => fan.destroy());
  flags.setRealm('moon');
  tag.mark(139, 4);
  stage.air.addChild(sign.view, pilot.view);
  stage.back.addChild(flags.view);
  stage.decor.addChild(tag.view);
  for (const roof of [0, 92, 0]) {
    stage.layout.roof = roof;
    stage.frame(0, 0);
    flags.hold(-2, fan, 0, 0.1, roof > 0);
    sign.update(10, 0, stage.layout);
    tag.update(0, 0.2, roof > 0);
    pilot.update(pilot.view.visible ? 0 : 7.1, 8, stage.layout);
    if (!pilot.view.visible) pilot.update(7.1, 8, stage.layout);
    assert.equal(pilot.view.visible, true);
    assert.deepEqual(
      [
        readType(sign.view),
        readType(flags.view),
        readType(tag.view),
        readType(pilot.view),
      ],
      [4, 1, 1, 1],
    );
  }
});

void test('both active shock rings follow the rising belt while the injury rim remains in screen space', async (t) => {
  const { stage } = await knockoutStage(t, false);
  const ink = new CombatInk();
  t.after(() => ink.dispose());
  const { layout } = stage;
  const { height } = layout;
  ink.rehang(layout);
  ink.shock(0.2, toUnit(layout, 0, -70).y, 1);
  ink.shock(0.7, toUnit(layout, 0, -120).y, 1);
  const group: unknown = ink.view.shader?.resources.ink;
  if (!group || typeof group !== 'object' || !('uniforms' in group))
    assert.fail('No ink');
  const slots = group.uniforms;
  if (
    !slots ||
    typeof slots !== 'object' ||
    !('uLeft' in slots) ||
    !('uRight' in slots)
  )
    assert.fail('No rings');
  const { uLeft, uRight } = slots;
  if (!(uLeft instanceof Float32Array) || !(uRight instanceof Float32Array))
    assert.fail('No points');
  for (const roof of [120, 101, 85, 85, 0]) {
    layout.roof = roof;
    ink.rehang(layout);
    ink.update(0, layout, false, 0.8);
    assert.ok(
      Math.abs((uLeft[1] ?? 0) * height - toScreen(layout, 0, -70).y) < 0.001,
    );
    assert.ok(
      Math.abs((uRight[1] ?? 0) * height - toScreen(layout, 0, -120).y) < 0.001,
    );
    assert.equal(ink.view.scale.y, layout.play);
  }
  const x = (0.2 * layout.width - layout.cx) / layout.zoom;
  stage.resize(knockoutScreen(568, 320));
  const { s } = bossBout(28);
  new BeltGravity('full').place(stage.layout, s);
  ink.rehang(stage.layout);
  const next = toUnit(stage.layout, x, -70);
  assert.ok(Math.abs((uLeft[0] ?? 0) - next.x) < 0.0001);
  assert.ok(Math.abs((uLeft[1] ?? 0) - next.y) < 0.0001);
});

void test('Ray’s highest yolk clears the live title and both buttons on shallow notched phones without changing the controls', () => {
  const { s } = bossBout(28);
  const gravity = new BeltGravity('full');
  for (const [width, height] of [
    [480, 300],
    [568, 300],
    [568, 320],
    [320, 375],
    [844, 390],
  ] as const) {
    const view = knockoutScreen(width, height);
    if (width > height) view.safe = { left: 44, right: 20, top: 0, bottom: 21 };
    else view.safe = { left: 0, right: 0, top: 44, bottom: 24 };
    const fit = fitLayout(view);
    const original = fitLayout(view);
    gravity.place(fit, { ...s, time: s.since + 1.62 });
    const shot = toScreen(fit, -119, -265);
    const { bout } = fit.sky;
    assert.ok(shot.y < fit.pads.L.y);
    assert.ok(shot.y < bout.top || fit.roof > bout.bottom);
    assert.equal(fit.span, fit.cx / fit.zoom);
    assert.deepEqual(fit.pads, original.pads);
    assert.equal(fit.portrait, original.portrait);
    gravity.place(fit, { ...s, phase: 'travel' });
    assert.deepEqual(fit, original);
  }
});
