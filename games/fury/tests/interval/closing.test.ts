import { LEGACY_MAX_DT } from '../../../../packages/host/src/index';
import { STEP } from '../../src/sim/tuning';
import { Stunts } from '../../src/view/stunts';
import { knockoutStage } from './knockout';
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
