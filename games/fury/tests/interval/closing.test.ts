import { unownedPass } from '../../../../packages/render/src/index';
import { DISTANT_BACKDROP } from '../../src/view/shaders/backdrop';
import { LEGACY_MAX_DT } from '../../../../packages/host/src/index';
import { STEP } from '../../src/sim/tuning';
import { Stunts } from '../../src/view/stunts';
import { knockoutScreen, knockoutStage } from './knockout';
import { random } from '../../../../packages/core/src/index';
import { KNOCKOUT_CUES } from '../../src/content/finish';
import { lootFountain, LOOT_ART } from '../../src/view/gear/loot';
import { curtainDelta } from '../../src/view/stage';
import { Acts } from '../../src/view/gear/acts';
import assert from 'node:assert/strict';
import test from 'node:test';
import { FURY_CUES } from '../../src/audio/cues';
import { wound } from '../../src/sim/combat/blast';
import { directCombat } from '../../src/view/director';
import type { Show } from '../../src/view/show';
import { FightPurse } from '../../src/view/controls/purse';
import { winningDelay } from '../../src/view/pony/strike';
import { bossBout, bossLaunch } from '../combat/late-cast';
import { standsLayout } from '../controls/stand-fixture';
import { stepOnce } from '../support/fury-bot';
import { letteringCanvas } from '../support/lettering';

function knockOutJaws() {
  const { s, host } = bossBout(1);
  const purse = new FightPurse();
  bossLaunch(s, host);
  assert.equal(winningDelay(s), 0);
  wound(s, host, host.hp, 'kick', 'perfect');
  for (const ev of stepOnce(s)) {
    if (ev.type === 'kill' || ev.type === 'coins') purse.add(ev);
  }
  assert.equal(s.phase, 'clear');
  const after = (ticks: number) => {
    for (let n = 0; n < ticks; n++) stepOnce(s);
    return s.time - s.since;
  };
  return { s, purse, after };
}

void test('a finishing hoof and its target hold half speed for a tenth of a second and catch up by breakup', () => {
  const { s, purse, after } = knockOutJaws();
  const start = after(6);
  assert.ok(Math.abs(start - winningDelay(s) - 0.025) < 1e-6);
  const contact = after(6);
  assert.ok(Math.abs(contact - winningDelay(s) - 0.05) < 1e-6);
  after(45);
  assert.equal(winningDelay(s), 0);
  purse.destroy({ children: true });
});

void test('the purse reveals the full kill, cake and judges’ reward after the hit without covering Pause on a 320px phone', (t) => {
  letteringCanvas(t);
  const { s, purse, after } = knockOutJaws();
  t.after(() => purse.destroy({ children: true }));
  const phone = standsLayout(320, 568);
  assert.equal(purse.last, 'jaws');
  assert.deepEqual([s.tally.score, s.tally.coins], [11060, 26]);
  assert.equal(purse.present(s, phone), true);
  assert.equal(purse.visible, false);
  assert.deepEqual([purse.score(s), purse.balance(s)], [0, 0]);
  after(100);
  assert.equal(purse.present(s, phone), true);
  assert.equal(purse.visible, true);
  assert.deepEqual(
    purse.children.flatMap((c) => ('text' in c ? [c.text] : [])),
    ['K.O.  +11,060', '+26'],
  );
  after(8);
  assert.deepEqual([purse.score(s), purse.balance(s)], [11060, 26]);
  for (const screen of [
    phone,
    standsLayout(568, 320),
    standsLayout(1280, 720),
  ]) {
    purse.present(s, screen);
    const cash = purse.getChildByLabel('winning coins');
    if (!cash) throw new Error('missing purse');
    assert.ok(cash.x + cash.width / 2 <= screen.board.beforePause);
    assert.ok(cash.x - cash.width / 2 >= screen.width / 2);
  }
  after(306);
  assert.equal(s.phase, 'pick');
  assert.equal(purse.present(s, phone), false);
  assert.equal(purse.last, null);
});

void test('the entrance roll, winning hit, bursting body and bell each play their own recording', () => {
  assert.equal(FURY_CUES.named['boss-crack'].sound, 'fury-clincher');
  assert.equal(FURY_CUES.named['last-bell'].sound, 'fury-bell');
  assert.equal(FURY_CUES.named['boss-wind'].sound, 'fury-scrunch');
  assert.equal(FURY_CUES.named['boss-slam'].sound, 'fury-stampede');
  assert.equal(FURY_CUES.named['boss-pop'].sound, 'fury-detonate');
  assert.equal(FURY_CUES.named['boss-roll'].sound, 'fury-rush');
});

void test('the louder crowd bed leaves room for the final bell and prize sting', () => {
  assert.equal(FURY_CUES.named['boss-cheer'].gain, 0.46);
  assert.equal(FURY_CUES.named['last-bell'].gain, 0.94);
});

void test('an empty celebration kick moves Buttercup and presses the pad without a second hit sound or camera punch', () => {
  const { s, purse } = knockOutJaws();
  purse.destroy({ children: true });
  const calls: string[] = [];
  const show = {
    pony: {
      kick: () => {
        calls.push('buck');
        return false;
      },
    },
    pads: { press: (side: number) => calls.push('pad ' + side) },
    stage: { zoomPunch: () => calls.push('impact') },
    cues: { play: (cue: string) => calls.push(cue) },
    cast: { blows: { expect: () => calls.push('target') } },
  } as unknown as Show;
  directCombat(show, s, {
    type: 'kick',
    side: -1,
    grade: 'good',
    d: 0,
    y: 0,
  });
  assert.deepEqual(calls, ['buck', 'pad -1']);
  directCombat(show, s, {
    type: 'kick',
    side: 1,
    grade: 'good',
    d: 92,
    y: 0,
  });
  assert.deepEqual(calls.slice(2), [
    'buck',
    'pad 1',
    'target',
    'impact',
    'kick-good',
  ]);
});

void test('a kill mid-frame at 15 fps bursts on the same frame as tick 60 and a paused winner holds the shot', () => {
  const { s, purse, after } = knockOutJaws();
  const acts = new Acts(purse);
  const heard: number[] = [];
  let age = 0;
  acts.after(0.5, () => heard.push(Math.round((s.time - s.since) * 120)));
  for (const ticks of [3, 8, 8, 8, 8, 8, 8, 8]) {
    after(ticks);
    const dt = curtainDelta(s, age, Math.min(0.05, ticks / 120));
    acts.update(dt);
    age += dt;
  }
  assert.deepEqual(heard, []);
  assert.equal(curtainDelta(s, age, 0), 0);
  after(8);
  acts.update(curtainDelta(s, age, 0.05));
  assert.deepEqual(heard, [67]);
  s.phase = 'travel';
  assert.equal(curtainDelta(s, age, 0.05), 0.05);
  purse.destroy({ children: true });
});

void test('a winning Riverdance at 12 and 15 Hz holds on pause and retires before the judges lift their scores', async (t) => {
  const { stage, art } = await knockoutStage(t, false);
  const stunts = new Stunts(art.common('sprites/straightLeg'));
  stage.decor.addChild(stunts.view);
  for (const ticks of [8, 10]) {
    const { s, purse, after } = knockOutJaws();
    stunts.riverdance(stage.layout.span);
    const legs = stunts.view.children.slice();
    const first = legs[0];
    if (!first) throw new Error('No first stamp');
    stage.closeUp(114, -86, s.stop);
    stage.finishTrick(stunts.view);
    const frame = (elapsed: number, stepped = elapsed) => {
      after(elapsed);
      const dt = Math.min(LEGACY_MAX_DT, stepped * STEP);
      const beat = curtainDelta(s, stage.closingAge, dt);
      stunts.update(dt, beat);
      stage.frame(beat, 0);
    };
    // The boss fell on the last tick of this frame.
    frame(0, ticks);
    assert.equal(Math.round(first.y), -659);
    for (let i = 0; i < 160; i += ticks) frame(ticks);
    assert.equal(legs.filter((leg) => leg.y >= -310).length, 8);
    assert.equal(Math.round(first.alpha * 100), 47);
    const held = [first.y, first.alpha, stage.closingAge];
    frame(0);
    assert.deepEqual([first.y, first.alpha, stage.closingAge], held);
    for (let i = 160; i < 180; i += ticks) frame(ticks);
    assert.equal(legs.filter((leg) => leg.destroyed).length, 8);
    purse.destroy({ children: true });
  }
});

void test('forty prizes erupt through Riverdance below the scoreboard and release the stage after rotation', async (t) => {
  const { stage, art, paper } = await knockoutStage(t, false);
  await Promise.all(LOOT_ART.map((path) => art.load(path)));
  const cues: string[] = [];
  const extras = new Acts(stage.fx);
  const machinery = new Acts(stage.decor);
  const show = {
    stage,
    art,
    extras,
    machinery,
    roll: random(742),
    cues: { play: (id: string) => cues.push(id) },
  } as unknown as Show;
  const stunts = new Stunts(art.common('sprites/straightLeg'));
  stage.decor.addChild(stunts.view);
  stunts.riverdance(stage.layout.span);
  const legs = stunts.view.children.slice();
  stage.finishTrick(stunts.view);
  const frame = (dt: number) => {
    stunts.update(dt);
    extras.update(dt);
    machinery.update(dt);
    stage.frame(dt, 0);
  };
  stage.closeUp(184, -96, 22);
  extras.after(KNOCKOUT_CUES.coin, () => lootFountain(show, 184, -96));
  frame(KNOCKOUT_CUES.coin);
  const prizes = stage.world.children
    .slice(0, stage.world.getChildIndex(stage.actors))
    .filter((child) => !legs.includes(child));
  assert.equal(prizes.length, 40);
  assert.deepEqual(
    legs.map((leg) => stage.world.getChildIndex(leg)),
    [32, 33, 34, 35, 36, 37, 38, 39],
  );
  assert.equal(paper.visible, true);
  assert.equal(
    prizes.filter((p) => p.x === 184 && Math.abs(p.y + 96) < 0.01).length,
    40,
  );
  for (let i = 0; i < 80; i++) {
    if (i === 10) stage.resize(knockoutScreen(568, 320));
    if (i === 50) stage.resize(knockoutScreen(320, 568));
    frame(1 / 60);
    for (const prize of prizes) {
      const bounds = prize.getBounds();
      assert.ok(bounds.minY >= stage.layout.board.bottom);
      assert.ok(bounds.minX >= 0 && bounds.maxX <= stage.layout.width);
    }
    if (i === 4) {
      const xs = prizes.map((p) => p.x);
      assert.ok(Math.max(...xs) - Math.min(...xs) > 48);
      const ys = prizes.map((p) => p.y);
      assert.ok(Math.min(...ys) < -160);
      frame(0);
      assert.deepEqual(
        prizes.map((p) => p.y),
        ys,
      );
    }
  }
  assert.deepEqual(cues, ['loot-coin']);
  frame(2);
  assert.equal(prizes.filter((p) => p.destroyed).length, 40);
  assert.equal(stage.world.getChildIndex(stage.actors), 0);
});

void test('the knockout payout unfolds between the score and perk row at every tick through the coin transfer', (t) => {
  letteringCanvas(t);
  const { s, purse, after } = knockOutJaws();
  t.after(() => purse.destroy({ children: true }));
  const screens = [
    standsLayout(320, 568),
    standsLayout(568, 320),
    standsLayout(1280, 720),
  ];
  after(81);
  for (let tick = 82; tick <= 112; tick++) {
    after(1);
    for (const layout of screens) {
      const { board, ui } = layout;
      assert.equal(purse.present(s, layout), true);
      const bounds = purse.getBounds();
      assert.ok(
        bounds.minY >= board.numbersY + 13 * ui,
        `score row at tick ${tick}: ${bounds.minY}`,
      );
      assert.ok(
        bounds.maxY <= board.statusY - 12 * ui,
        `perk row at tick ${tick}: ${bounds.maxY}`,
      );
      assert.ok(
        bounds.minX >= board.left - ui && bounds.maxX <= board.beforePause,
      );
    }
  }
  assert.equal(purse.alpha, 1);
});

void test('the crowd and scenery share one depth pass through rotation and recoil while the ground and fighters stay crisp', async (t) => {
  const { stage } = await knockoutStage(t, false);
  const depth = unownedPass(DISTANT_BACKDROP);
  t.after(() => depth.dispose());
  stage.focusBackground(depth.filter);
  const far = stage.back.parent;
  if (!far) assert.fail('Crowd lost its parent');
  assert.equal(far.filters?.length, 1);
  assert.equal(far.filters?.[0], depth.filter);
  assert.equal(stage.scenery.view.parent, far);
  assert.equal(stage.air.parent, far);
  for (const sharp of [
    stage.terrain,
    stage.floor,
    stage.decor,
    stage.actors,
    stage.fx,
    stage.screen,
  ]) {
    assert.equal(sharp.parent === far, false);
  }
  assert.equal(far.alpha, 1);
  assert.equal(stage.back.alpha, 1);
  const bounds = far.filterArea;
  if (!bounds) assert.fail('Missing backdrop bounds');
  for (const [w, h] of [
    [320, 568],
    [844, 390],
    [1280, 720],
    [390, 844],
  ] as const) {
    stage.resize(knockoutScreen(w, h));
    stage.shake(1);
    stage.frame(1 / 60, 0);
    assert.equal(far.filterArea, bounds);
    assert.equal(bounds.width, w);
    assert.equal(bounds.height, stage.layout.play);
    assert.equal(stage.back.x, stage.world.x);
    assert.equal(stage.back.y, stage.world.y);
    assert.equal(stage.back.rotation, stage.world.rotation);
    assert.equal(stage.back.scale.x, stage.world.scale.x);
    assert.equal(far.filters?.[0], depth.filter);
  }
});
