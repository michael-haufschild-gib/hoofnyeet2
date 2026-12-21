import assert from 'node:assert/strict';
import test, { before, type TestContext } from 'node:test';
import { FURY_CUES } from '../../src/audio/cues';
import { CIRCUIT } from '../../src/sim/content/worlds';
import type { BossActor } from '../../src/sim/content/bosses';
import {
  bossAmmo,
  bossAt,
  plusOneAt,
  standardRoute,
  REALMS,
  type RealmId,
  WAVES,
} from '../../src/sim/content/realms';
import { createFury } from '../../src/sim/sim';
import { STEP } from '../../src/sim/tuning';
import { fitLayout } from '../../src/view/stage';
import { FuryArt } from '../../src/view/art';
import { PARTS } from '../../src/view/players/directory';
import { costumePath, stopArt } from '../../src/view/players/program';
import { CastMember } from '../../src/view/players/member';
import { stepOnce } from '../support/fury-bot';
import { shaderCanvas } from '../support/shader-canvas';
import { isPaintedSprite } from '../support/theatre';
import { bookCompany } from '../../src/view/openers/booking';

before(() => bookCompany());

const CAST = [
  ['jaws', 'flexPig', 'curl', 'pork link'],
  ['piano', 'magicRabbit', 'serve', 'rabbit ears'],
  ['officeGoose', 'judgeEgg', 'ruff', 'appeal'],
  ['mothership', 'cheddar', 'curse', 'wizard hat'],
  ['reaper', 'bride', 'point', 'afterwife'],
  ['lobster', 'siren', 'tail', 'fishtail'],
  ['turkey', 'dachshund', 'tail', 'hot dog'],
  ['boar', 'balletLeg', 'salute', 'dancer skull'],
  ['diva', 'ramMaestro', 'baton', 'bare bones'],
  ['appendix', 'looAngel', 'wing', 'porcelain wing'],
  ['cuckoo', 'guinea', 'remote', 'lost remote'],
  ['sun', 'panicEgg', 'cap', 'sunny side'],
] as const;

void test('a traveling opener can dress its witness on a cold stop with the pages already on the bill', () => {
  for (const [actor, guest] of CAST) {
    const sheet = PARTS.get(guest);
    if (!sheet) throw new Error('Missing guest ' + guest);
    const home = REALMS.find((realm) => realm.boss === actor);
    const route = standardRoute().filter((id) => id !== home?.id);
    if (home) route.splice(7, 0, home.id);
    const stop = home ? 8 : CIRCUIT - 1;
    const bill = home ? plusOneAt(route, stop) : bossAt(route, stop);
    assert.equal(bill?.actor, actor);
    const files = stopArt(route, stop);
    for (const name of [
      sheet.page,
      'paddock',
      'nightshift',
      'hotseat',
      'boudoir',
    ] as const)
      assert.equal(
        files.has(costumePath(name)),
        true,
        actor + ' needs ' + name,
      );
  }
});

function child(owner: CastMember['sprite'], name: string) {
  const part = owner.getChildByLabel(name, true);
  if (!part) throw new Error('Missing ' + name + ' in ' + owner.label);
  return part;
}

function opening(t: TestContext, actor: BossActor, seed: number, span: number) {
  shaderCanvas(t);
  const home = REALMS.find((realm) => realm.boss === actor);
  const route: RealmId[] = home ? [home.id, 'farm'] : ['farm'];
  const state = createFury({ seed, route });
  state.phase = 'wave';
  state.wave = WAVES - 1;
  for (let i = 0; i < 60 && !state.enemies.length; i++) stepOnce(state);
  const host = state.enemies.find((enemy) => enemy.kind === 'boss');
  if (!host || host.path.type !== 'arc') throw new Error(actor);
  assert.equal(host.actor, actor);
  const art = new FuryArt();
  const member = new CastMember(art, state, host, false);
  const body = member.sprite;
  const path = host.path;
  function draw(p: number) {
    if (!host) throw new Error(actor);
    const time = path.at + path.span * p;
    while ((state.step + 1) * STEP < time) stepOnce(state);
    member.place(state, host, time, span);
  }
  t.after(() => {
    if (!body.destroyed) body.destroy({ children: true });
    member.shadow.destroy({ context: true });
    art.dispose();
  });
  draw(0);
  return { state, host, body, draw };
}

void test('both recorded hammer attacks coincide with the clock sparks when a phone skips over contact', (t) => {
  const { state, host, body, draw } = opening(t, 'cuckoo', 11, 290);
  if (host.path.type !== 'arc') throw new Error('Missing bell arc');
  const { at, span } = host.path;
  const bells = FURY_CUES.ahead?.(state, at, at + span)?.filter(
    (note) => note.cue === 'bell-hammer',
  );
  assert.equal(bells?.length, 2);
  for (const [i, spark] of ['ring', 'snooze'].entries()) {
    const note = bells?.[i];
    if (!note) throw new Error('Missing hammer attack');
    const when = (note.atS + 0.015 - at) / span;
    draw(when - 0.0001);
    assert.equal(child(body, spark).visible, false);
    draw(when + 0.017);
    assert.equal(child(body, spark).visible, true);
  }
});

void test('both perches bring every first-circuit boss from beyond the edge to the floor by its first beat', (t) => {
  for (const [actor] of CAST) {
    const sides = [];
    for (const [seed, span] of [
      [11, 290],
      [12, 580],
    ] as const) {
      const { host, body, draw } = opening(t, actor, seed, span);
      sides.push(host.side);
      assert.ok(Math.abs(body.x) > span + 130, actor);
      draw(0.31);
      assert.ok(body.x * host.side < span - 55, actor);
      assert.ok(body.x * host.side >= 159, actor);
      assert.ok(Math.abs(body.y - body.pivot.y * body.scale.y) < 1, actor);
      assert.equal(child(body, 'loaded').visible, false);
    }
    assert.equal(sides[0], -(sides[1] ?? 0));
  }
});

void test('each live victim struggles before the blow and leaves a distinct trace while the first shot emerges', (t) => {
  for (const [actor, guest, limb, mark] of CAST) {
    const { state, host, body, draw } = opening(t, actor, 11, 290);
    draw(0.29);
    const player = child(body, guest);
    const arm = child(player, limb);
    const angle = arm.rotation;
    assert.equal(player.visible, true, actor);
    const trace = child(body, mark);
    assert.equal(trace.visible, false, actor);
    draw(0.41);
    assert.notEqual(arm.rotation, angle, actor);
    draw(0.73);
    assert.equal(player.visible, false, actor);
    assert.equal(trace.visible, true, actor);
    assert.equal(child(body, 'loaded').visible, true, actor);
    assert.equal(state.tally.kills, 0);
    assert.equal(state.enemies.length, 1);
    draw(1);
    assert.equal(child(body, 'overture').visible, false);
    while ((state.step + 1) * STEP < host.next) stepOnce(state);
    const shot = stepOnce(state).find((ev) => ev.type === 'shot');
    assert.equal(shot?.owner, host.uid);
    assert.equal(
      state.enemies.find((e) => e.owner === host.uid)?.actor,
      bossAmmo(actor),
    );
    body.destroy({ children: true });
    assert.equal(arm.destroyed, true, actor);
    assert.equal(trace.destroyed, true, actor);
  }
});

void test('the second note starts on the open mouth even if a frame skips straight to the loaded shot', (t) => {
  const { body, draw } = opening(t, 'diva', 12, 290);
  const face = child(body, 'face');
  const wave = child(face, 'vibrato');
  draw(0.508);
  assert.equal(wave.visible, true);
  draw(0.769);
  assert.equal(wave.visible, false);
  draw(1.024);
  assert.equal(child(body, 'overture').visible, false);
  assert.equal(child(body, 'loaded').visible, true);
  assert.equal(child(face, '3').visible, true);
  assert.equal(wave.visible, true);
  const width = wave.scale.x;
  draw(1.091);
  assert.notEqual(wave.scale.x, width);
  body.destroy({ children: true, context: true });
  assert.equal(wave.destroyed, true);
});

void test('on either side the curved blade, gavel and plungers reach flesh while held limbs stay caught', (t) => {
  // Painted tips and the point they bite, in the two rigs' local axes.
  const blows = [
    ['reaper', 0.497, 'blade', 121, -3, 'bride', 'veil', 0, 12, 8],
    ['officeGoose', 0.53, 'gavel', 108, -54, 'judgeEgg', 'robe', 0, 0, 11],
    ['appendix', 0.462, 'brush', 72, -76, 'looAngel', 'china', -18, 3, 9],
    ['lobster', 0.42, 'plunger', 99, -38, 'siren', 'pout', -23, 7, 0.01],
    ['turkey', 0.409, 'squawk', -26, -52, 'dachshund', 'tail', 0, -8, 0.01],
    ['boar', 0.326, 'snout', -81, 6, 'balletLeg', 'toe', 0, 33, 0.01],
  ] as const;
  for (const [actor, tick, tool, x, y, guest, limb, u, v, tolerance] of blows) {
    for (const seed of [11, 12]) {
      const { body, draw } = opening(t, actor, seed, 290);
      draw(0.28);
      draw(tick);
      const a = body.toLocal({ x, y }, child(body, tool));
      const b = body.toLocal({ x: u, y: v }, child(child(body, guest), limb));
      assert.ok(
        Math.hypot(a.x - b.x, a.y - b.y) < tolerance,
        tool + ' missed ' + guest,
      );
    }
  }
});

void test('the clock launches the remote over the hammer in either direction and the loose switch lands back on the dial', (t) => {
  for (const [seed, span] of [
    [11, 290],
    [12, 418],
  ] as const) {
    const { body, draw } = opening(t, 'cuckoo', seed, span);
    const clock = child(body, 'clock');
    const spare = child(body, 'spare');
    const remote = child(body, 'remote');
    const winder = child(body, 'lost remote');
    draw(0.469);
    assert.equal(remote.renderable, true);
    assert.equal(winder.visible, false);
    for (const p of [0.55, 0.69]) {
      draw(p);
      assert.equal(remote.renderable, false);
      assert.equal(winder.visible, true);
      const rig = spare.parent;
      if (!rig) throw new Error('No clock rig');
      assert.equal(winder.parent === rig, true);
      assert.ok(rig.getChildIndex(winder) > rig.getChildIndex(spare));
    }
    for (const p of [0.81, 1.08]) {
      draw(p);
      const pose = clock.toLocal({ x: 0, y: 0 }, winder);
      assert.ok(Math.abs(pose.x + 56) < 0.01);
      assert.ok(Math.abs(pose.y - 6) < 0.01);
    }
  }
});

function fingerPoint(part: CastMember['sprite'], x: number, y: number) {
  if (!isPaintedSprite(part)) throw new Error('Missing switch art');
  return part.toGlobal({
    x: part.texture.width * (x - part.anchor.x),
    y: part.texture.height * (y - part.anchor.y),
  });
}

void test('the narrow phone keeps the inventor’s thumb and aerial together through release and clear of the edge at rest', (t) => {
  for (const seed of [11, 12]) {
    const { body, draw } = opening(t, 'cuckoo', seed, 290);
    const held = child(child(body, 'remote'), '2');
    const thrown = child(body, 'lost remote');
    draw(0.47);
    for (const [u, v] of [
      [0.1, 0.15],
      [0.47, 0.48],
      [0.96, 0.69],
    ] as const) {
      const a = fingerPoint(held, u, v);
      const b = fingerPoint(thrown, u, v);
      assert.ok(
        Math.hypot(a.x - b.x, a.y - b.y) < 3.5,
        'Detached hand jumps on impact',
      );
    }
    for (let step = 70; step <= 125; step++) {
      draw(step / 100);
      const tip = fingerPoint(thrown, 0.1, 0.15);
      assert.ok(Math.abs(tip.x) < 290, 'Remote exits the playfield');
    }
  }
});

void test('the severed remote clears the opponent’s name during its flight on a wide screen', (t) => {
  const board = fitLayout(
    {
      width: 1280,
      height: 720,
      dpr: 1,
      safe: { top: 0, right: 0, bottom: 0, left: 0 },
    },
    'desktop',
  );
  const safe = board.board.bout.statusY + 24 * board.ui;
  for (const seed of [11, 12]) {
    const { body, draw } = opening(t, 'cuckoo', seed, board.span);
    const arm = child(body, 'lost remote');
    for (let tick = 48; tick <= 80; tick++) {
      draw(tick / 100);
      for (const [x, y] of [
        [0.1, 0.15],
        [0.47, 0.48],
        [0.96, 0.69],
      ] as const) {
        const tip = fingerPoint(arm, x, y);
        const top = board.ground + board.zoom * tip.y;
        assert.ok(
          top > safe,
          'Remote behind billing at ' + tick + '% (y = ' + top + ')',
        );
      }
    }
  }
});

void test('a second whack shakes the dial without pulling the airborne switch down and throwing it twice', (t) => {
  const { body, draw } = opening(t, 'cuckoo', 11, 418);
  const thrown = child(body, 'lost remote');
  let previousY = 0;
  let falling = false;
  for (let tick = 47; tick <= 79; tick++) {
    draw(tick / 100);
    const y = body.toLocal({ x: 0, y: 0 }, thrown).y;
    if (y > previousY) falling = true;
    if (falling) assert.ok(y >= previousY - 0.5, 'Pulled up at ' + tick + '%');
    previousY = y;
  }
  assert.equal(falling, true);
});
