import { bookCompany } from '../../src/view/openers/booking';
import assert from 'node:assert/strict';
import test, { type TestContext } from 'node:test';
import { furyControls } from '../../src/controls';
import { venueAt } from '../../src/sim/content/venues';
import { specialReady } from '../../src/sim/combat/charge';
import { specialCost } from '../../src/sim/types/special';
import type { FuryEvent } from '../../src/sim/types/types';
import { STEP } from '../../src/sim/tuning';
import { BeltGravity } from '../../src/view/controls/gravity';
import { CastView } from '../../src/view/cast';
import { PonyView } from '../../src/view/pony-view';
import { TapeView } from '../../src/view/tape';
import { playButtons } from '../combat/entrants';
import { bossBout, loadBarrel } from '../combat/late-cast';
import { knockoutScreen, knockoutStage } from '../interval/knockout';
import { mountPainting, midwayScene } from '../scenery/workshop';
import { stepOnce } from '../support/fury-bot';
import { letteringCanvas } from '../support/lettering';

function turn(width: number, height: number, inset = false) {
  const view = knockoutScreen(width, height);
  if (inset) {
    view.safe =
      width > height
        ? { left: 44, right: 20, top: 0, bottom: 21 }
        : { left: 0, right: 0, top: 44, bottom: 24 };
  }
  return view;
}

async function ceilingCast(t: TestContext) {
  letteringCanvas(t);
  const kit = ['helmet', 'wig', 'honk', 'heavy', 'spikes'] as const;
  const { s, host } = bossBout(28, 11, 0, [...kit]);
  const { stage, art } = await knockoutStage(t, false);
  s.tally.style = s.checkpoint.tally.style = 30;
  await Promise.all([bookCompany(), art.prepareStop(s.route, s.stop, s.perks)]);
  const gravity = new BeltGravity('full');
  const pony = new PonyView(art, undefined, stage);
  const tape = new TapeView();
  stage.actors.addChild(pony.view);
  stage.floor.addChild(pony.shadow);
  stage.screen.addChild(tape.view);
  const pose = (dt: number) => {
    const layout = stage.layout;
    gravity.place(layout, s);
    pony.update(s, s.time, dt, layout.zoom);
    tape.update(s, layout, dt);
    stage.frame(dt, 0);
    return layout;
  };
  const resize = (v: ReturnType<typeof turn>) => {
    stage.resize(v);
    const layout = pose(0);
    assert.deepEqual(layout.pads, furyControls(v).pads);
    return layout;
  };
  const cast = new CastView(stage.actors, stage.floor, art);
  t.after(() => cast.clear());
  function draw(fire?: { owner: number; uid: number }) {
    const { layout } = stage;
    if (fire) {
      cast.fire(s, fire.owner, fire.uid);
      cast.enter(s, fire.uid, layout.span);
    }
    cast.update(s, s.time, STEP, layout.span);
    pose(STEP);
  }
  return { s, host, stage, art, pony, tape, resize, pose, cast, draw };
}

void test('ten hats stay on the moving head and clear POWER and SPECIAL throughout the Yolk Belt lift and a held rotation', async (t) => {
  const { s, pony, resize, pose } = await ceilingCast(t);
  s.tape = [1];
  resize(turn(568, 320));
  const socket = pony.view.getChildByLabel('hats', true);
  const pile = socket?.children[0];
  if (!pile || !socket) assert.fail('Missing head socket');
  assert.equal(pile.children.length, 10);
  const bottom = pile.children[0],
    crown = pile.children[9];
  if (!bottom || !crown) assert.fail('Missing brim or crown');
  const clear = (layout: ReturnType<typeof pose>) => {
    const edge =
      layout.sky.bout.top > layout.roof
        ? Math.min(layout.ground, layout.sky.bout.top)
        : layout.ground;
    assert.ok(
      pile.getBounds().maxY < edge,
      'worn brims must clear the live tape and the lower keys',
    );
    const joint = socket.toLocal({ x: 0, y: 0 }, bottom);
    assert.ok(
      Math.abs(joint.x) < 1e-5 &&
        Math.abs(joint.y - pony.outfit.hatLift) < 1e-5,
    );
    assert.ok(crown.width > 40 && crown.visible);
    assert.equal(pile.children[9], crown);
  };
  for (let i = 0; i < 85; i++) {
    clear(pose(STEP));
    stepOnce(s);
  }
  for (const screen of [
    turn(320, 568),
    turn(480, 300, true),
    turn(844, 390, true),
    turn(568, 320),
    turn(390, 844, true),
  ]) {
    clear(resize(screen));
    const before = crown.getGlobalPosition();
    clear(pose(0));
    assert.deepEqual(crown.getGlobalPosition(), before);
  }
  assert.equal(crown.y, -135);
  assert.equal(pile.scale.y, 1);
});

void test('one paid tap and a full tape keep their own strip below the inverted opening and above both kick pads', async (t) => {
  const { s, tape, resize, pose } = await ceilingCast(t);
  for (const screen of [
    turn(320, 568),
    turn(320, 375, true),
    turn(390, 844, true),
    turn(480, 300, true),
    turn(568, 320),
  ]) {
    const l = resize(screen);
    for (const length of [1, 8]) {
      s.tape = length === 1 ? [1] : [-1, 1, -1, 1, -1, 1, -1, 1];
      for (const dt of [0, 0.2]) {
        pose(dt);
        assert.equal(tape.view.visible, true);
        const marks = tape.view.children.slice(2).filter((m) => m.visible);
        assert.equal(marks.length, length);
        for (const m of marks) {
          const b = m.getBounds();
          assert.ok(
            b.minY > l.sky.bout.bottom,
            'the boss card must leave every live arrow visible',
          );
          assert.ok(b.maxY < l.pads.L.y);
        }
      }
    }
  }
});

void test('the Yolk Belt face rolls upright with its gaze and beak still pointing at the targeted neighbour', (t) => {
  const { rig, find, frame } = midwayScene(t, 29);
  const orb = find('orb');
  const eyes = find('eyes');
  const beak = find('kiss');
  const gaze = () => {
    const eye = eyes.getGlobalPosition();
    const mouth = beak.getGlobalPosition();
    assert.ok(eye.y < mouth.y);
    assert.ok(
      mouth.x < eye.x && eye.x < orb.getGlobalPosition().x,
      'look back towards the queue',
    );
    assert.ok(
      eyes.getGlobalTransform().a > 0 && beak.getGlobalTransform().a > 0,
      'match the painted left-facing pupils',
    );
  };
  frame(1.84 * 1.54);
  gaze();
  rig.view.scale.y *= -1;
  for (const dt of [1.18, 1.34, 2.1]) {
    rig.beltAge = dt;
    frame(1.84 * 1.54);
    gaze();
  }
  rig.view.scale.y *= -1;
  rig.beltAge = undefined;
  frame(1.84 * 1.54);
  gaze();
});

void test('the live hiccup catches the airborne shell with one spray rooted to the same patch as the stain', (t) => {
  const { rig, frame } = midwayScene(t, 29);
  const shell = rig.view.getChildrenByLabel('queue', true)[15];
  const [stain, drop] = rig.view.getChildrenByLabel('spot', true);
  const spray = rig.view.getChildrenByLabel('burst', true)[0];
  if (!shell || !stain || !drop || !spray)
    assert.fail('Missing shell or splash');
  rig.view.scale.y *= -1;
  rig.beltAge = 0.65;
  frame(2.0799 * 1.54);
  assert.ok(shell.rotation > 0.4);
  assert.deepEqual(
    [stain.visible, drop.visible, spray.visible],
    [true, true, true],
  );
  const spot = stain.getGlobalPosition();
  const splat = spray.getGlobalPosition();
  const bead = drop.getGlobalPosition();
  assert.ok(
    Math.hypot(spot.x - bead.x, spot.y - bead.y) < 1,
    'hit the moving shell',
  );
  assert.ok(
    Math.hypot(spot.x - splat.x, spot.y - splat.y) < 1,
    'burst at contact',
  );
  const base = shell.toLocal(spot);
  rig.beltAge = 0.96;
  frame(2.2 * 1.54);
  const now = shell.toLocal(stain.getGlobalPosition());
  assert.ok(
    Math.hypot(base.x - now.x, base.y - now.y) < 0.01,
    'stay on the shell as it lands',
  );
});

void test('Ray rolls without a phantom round as the inverted Postmaster charges across a phone turn', async (t) => {
  const { s, host, stage, resize, draw } = await ceilingCast(t);
  resize(turn(320, 568));
  for (let tick = 1; tick <= 225; tick++) {
    if (tick === 148) resize(turn(568, 320, true));
    const launched = stepOnce(s).some((e) => e.type === 'shot');
    assert.equal(launched, false);
    draw();
    if (tick < 134) continue;
    const wheel = stage.actors.getChildByLabel('rolling rind', true);
    if (!wheel?.visible) assert.fail('Missing Ray');
    const box = wheel.getBounds();
    assert.ok(box.width > 32 && box.maxY < stage.layout.pads.L.y, 't=' + tick);
  }
  assert.equal(host.bout?.move, 'roll');
  assert.equal(s.enemies[1]?.bout?.move, 'catch');
});

void test('the staged lava and stamp hand off their plates at the inverted muzzles as the phone turns', async (t) => {
  const { s, host, stage, resize, cast, draw } = await ceilingCast(t);
  assert.equal(host.actor, 'ray');
  const post = s.enemies[1];
  if (post?.actor !== 'postmaster') assert.fail('Missing Postmaster');
  loadBarrel(host);
  loadBarrel(post);
  const launches: string[] = [];
  resize(turn(320, 568));
  for (let i = 0; i < 200; i++) {
    if (i === 93) resize(turn(568, 320, true));
    if (i === 148) resize(turn(320, 568));
    const { actors } = stage;
    const fire = stepOnce(s).find((ev) => ev.type === 'shot');
    const gun = fire && cast.headliner(fire.owner)?.getChildByLabel('loaded');
    const current = gun?.getGlobalPosition();
    const helmet = actors
      .getChildrenByLabel('tin helmet')
      .find((h) => h.x * (gun?.parent?.x ?? 0) > 0);
    const pin = helmet?.getGlobalPosition();
    draw(fire);
    if (!fire) continue;
    const round = s.enemies.find((e) => e.uid === fire.uid);
    const sprite = round && actors.getChildByLabel(round.actor);
    if (!round || !gun || !sprite || !current || !helmet || !pin)
      assert.fail('Expected a single plated round');
    launches.push(round.actor);
    assert.equal(round.hard, true);
    assert.equal(gun.visible, false);
    assert.equal(helmet.parent, actors);
    assert.ok(helmet.zIndex > sprite.zIndex);
    const next = sprite.getGlobalPosition(),
      cap = helmet.getGlobalPosition();
    assert.ok(Math.hypot(next.x - current.x, next.y - current.y) < 0.01);
    assert.ok(Math.hypot(cap.x - pin.x, cap.y - pin.y) < 0.01);
    assert.ok(cap.y > next.y);
  }
  assert.deepEqual(launches, ['lavaYolk', 'stampEgg']);
});

void test('the whole staged lava yolk and its tin lip rise clear of the short phone controls', async (t) => {
  const { s, host, stage, resize, draw } = await ceilingCast(t);
  loadBarrel(host);
  const layout = resize(turn(568, 320));
  const edge = Math.min(layout.pads.P.y, layout.pads.S.y);
  let high = 0;
  for (let i = 0; i < 232; i++) {
    draw(stepOnce(s).find((ev) => ev.type === 'shot'));
    const shot = stage.actors.getChildByLabel('lavaYolk');
    if (!shot?.visible) continue;
    const plate = stage.actors
      .getChildrenByLabel('tin helmet')
      .find((p) => p.x * shot.x > 0);
    if (!plate) assert.fail('The first shot needs its tin helmet');
    const y = shot.getGlobalPosition().y;
    const rim = plate.getGlobalPosition().y;
    high = Math.max(high, y);
    assert.ok(y + shot.height * layout.zoom * 0.38 < edge, 'clear POWER');
    assert.ok(rim + plate.height * layout.zoom * 0.45 < edge, 'clear both');
  }
  assert.ok(high > layout.roof + 250 * layout.zoom);
});

void test('the reversed Yolk Belt keeps the painted station and the beak above the active buttons in both short layouts', async (t) => {
  const { s, stage, art, resize } = await ceilingCast(t);
  const { plate } = midwayScene(t, 29);
  const paper = await mountPainting(art, venueAt(s.route, s.stop), 0, plate);
  stage.scenery.view.addChild(paper.view);
  const beak = paper.view.getChildByLabel('kiss', true);
  if (!beak) assert.fail('Missing beak');
  s.time = s.since + 1.8;
  for (const screen of [
    turn(568, 320),
    turn(568, 300, true),
    turn(480, 300, true),
    turn(844, 390, true),
    turn(320, 568),
  ]) {
    const layout = resize(screen);
    paper.fit(layout.width, layout.ground, layout.lane);
    paper.react(s, layout);
    paper.place(0, 1.84 * 1.54, 3);
    const edge = Math.min(layout.play, layout.pads.S.y);
    assert.ok(beak.getBounds().maxY < edge, 'the hiccup clears SPECIAL');
    const sky = paper.view.children[0];
    if (!sky) assert.fail('Missing plate');
    assert.ok(sky.getBounds().maxY >= layout.play);
  }
});

void test('L L POWER SPECIAL across two phone turns fires once with a full bank and keeps the helmet on the reversed head', async (t) => {
  const { s, pony, resize, pose } = await ceilingCast(t);
  s.tally.hits = specialCost(s.stop);
  resize(turn(320, 568));
  const hat = pony.view.getChildByLabel('helmet', true);
  const stack = pony.view.getChildByLabel('hats', true);
  if (!hat || !stack) assert.fail('Missing earned kit');
  const fired = (ev: FuryEvent) => ev.type === 'special' && ev.stage === 'fire';
  const issue = (slot: number, key: 'P' | 'L' | 'sDown') => {
    while (s.step < start + slot * 19) {
      stepOnce(s);
      pose(STEP);
    }
    const events = playButtons(s, key);
    for (const ev of events) if (ev.type === 'kick') pony.kick(s, ev);
    return events.filter(fired).length;
  };
  const start = s.step;
  assert.equal(issue(0, 'L') + issue(1, 'L') + issue(2, 'P'), 0);
  resize(turn(568, 320, true));
  assert.equal(issue(3, 'sDown'), 0);
  const layout = resize(turn(480, 300, true));
  const pending = playButtons(s, 'sUp');
  for (let tick = 0; tick < 3; tick++) pending.push(...playButtons(s));
  assert.equal(pending.filter(fired).length, 1);
  assert.equal(specialReady(s), true);
  assert.deepEqual(s.meter.special?.footwork, { code: 'LLRR.LL', side: -1 });
  for (let i = 0; i < 90; i++) {
    pose(STEP);
    assert.ok(hat.getBounds().maxY < layout.pads.P.y);
    assert.ok(stack.getBounds().maxY < layout.pads.S.y);
    assert.equal(hat.parent?.label, 'headstall');
    assert.equal(stepOnce(s).some(fired), false);
  }
});
