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

void test('a finishing hoof and its target share six slow ticks before they both catch up to the real clock', () => {
  const { s, purse, after } = knockOutJaws();
  const age = after(18);
  assert.ok(Math.abs(age - winningDelay(s) - 1 / 24) < 1e-6);
  after(60);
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
