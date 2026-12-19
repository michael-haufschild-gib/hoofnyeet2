import assert from 'node:assert/strict';
import test, { type TestContext } from 'node:test';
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
import { FuryArt } from '../../src/view/art';
import { PARTS } from '../../src/view/players/directory';
import { costumePath, stopArt } from '../../src/view/players/program';
import { CastMember } from '../../src/view/players/member';
import { stepOnce } from '../support/fury-bot';
import { shaderCanvas } from '../support/shader-canvas';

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
