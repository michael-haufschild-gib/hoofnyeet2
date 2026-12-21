import assert from 'node:assert/strict';
import test, { type TestContext } from 'node:test';
import { scuff } from '../../../src/sim/combat/carry';
import { modsFor } from '../../../src/sim/gear/perks';
import { STEP } from '../../../src/sim/tuning';
import type { Enemy, FuryState, Side } from '../../../src/sim/types/types';
import { marchingSheep } from '../../combat/entrants';
import { contactStage } from '../../support/contacts';
import { shoeTip } from '../shoe-tip';

type Ring = ReturnType<typeof contactStage>;

function onBody({ actors, cast, pony }: Ring, target: Enemy) {
  const flank = { x: 0, y: 0 };
  assert.equal(cast.target(target.uid, target.side, actors, flank), true);
  const foot = shoeTip(pony, target.side);
  const gap = Math.hypot(foot.x - flank.x, foot.y - flank.y);
  assert.ok(gap < 0.01, 'heel missed the moving flank by ' + gap);
}

function drive(s: FuryState, target: Enemy) {
  s.missiles.push({
    uid: ++s.uid,
    kind: 'drive',
    side: target.side,
    actor: 'sheep',
    d: target.d - 5,
    end: 360,
    pierce: 2,
    chain: 1,
    big: true,
    bounced: false,
  });
}

function bill(t: TestContext, side: Side, level: number) {
  const ring = contactStage(t);
  const { s, advance, draw } = ring;
  s.stop = level - 1;
  const tin = marchingSheep(s, 31 * STEP, side);
  tin.actor = 'mascara';
  tin.hard = true;
  tin.riders = 1;
  const next = marchingSheep(s, 31 * STEP + 0.08, side);
  while (s.step < 30) advance();
  scuff(s, side);
  draw(290);
  return { ...ring, tin, next, key: side === 1 ? 'R' : 'L' } as const;
}

void test('a clang and charged drive in one tick keep the heel on the first body and bowl the second independently', (t) => {
  for (const side of [-1, 1] as const) {
    for (const level of [37, 49]) {
      const ring = bill(t, side, level);
      const { s, advance, cast, draw, key, tin, next, actors } = ring;
      drive(s, tin);
      const events = advance(key);
      assert.deepEqual(
        events.flatMap((e) =>
          e.type === 'clang' || e.type === 'bowled' ? [[e.type, e.uid]] : [],
        ),
        [
          ['clang', tin.uid],
          ['bowled', tin.uid],
        ],
      );
      draw(290);
      onBody(ring, tin);
      assert.equal(advance().find((e) => e.type === 'bowled')?.uid, next.uid);
      for (let age = 1; age <= 6; age++) {
        if (age > 1) advance();
        draw(290);
        onBody(ring, tin);
        assert.equal(cast.blows.held(next.uid, 'splash'), true);
      }
      advance();
      draw(290);
      assert.equal(cast.where(tin.uid), null);
      assert.equal(cast.blows.held(next.uid, 'splash'), true);
      assert.equal(actors.getChildrenByLabel('rider').length, 1);
      advance();
      draw(290);
      assert.equal(cast.where(next.uid), null);
      assert.equal(s.tally.kills, 3, 'both bodies and the rider');
    }
  }
});

void test('a drive three ticks after the clang keeps the original foot clock and the later exit through a reversal', (t) => {
  const ring = bill(t, -1, 49);
  const { s, advance, draw, tin, cast, pony, key } = ring;
  advance(key);
  draw();
  advance();
  advance();
  drive(s, tin);
  assert.equal(advance('R').find((e) => e.type === 'bowled')?.uid, tin.uid);
  draw();
  assert.equal(pony.view.scale.x, -1);
  onBody(ring, tin);
  while (s.step < 37) advance();
  draw();
  onBody(ring, tin);
  advance();
  draw();
  assert.equal(pony.heelAt(-1, cast.impactClock), undefined);
  assert.equal(cast.blows.held(tin.uid, 'splash'), true);
  advance();
  advance();
  draw();
  assert.equal(cast.blows.held(tin.uid), true);
  advance();
  draw();
  assert.equal(cast.where(tin.uid), null);
});

void test('a drive arriving seven ticks after a clang can carry an undrawn shoe but cannot revive a released one', (t) => {
  for (const painted of [false, true]) {
    const ring = bill(t, 1, 49);
    const { s, advance, draw, tin, cast, pony, key } = ring;
    advance(key);
    if (painted) draw();
    while (s.step < 37) advance();
    drive(s, tin);
    assert.equal(advance().find((e) => e.type === 'bowled')?.uid, tin.uid);
    draw();
    assert.equal(cast.blows.held(tin.uid, 'splash'), painted);
    if (painted) assert.equal(pony.heelAt(1, cast.impactClock), undefined);
    else onBody(ring, tin);
    while (s.step < 44) advance();
    draw();
    if (!painted) onBody(ring, tin);
    advance();
    draw();
    assert.equal(cast.where(tin.uid), null);
  }
});

void test('a sided clang clears the twisting rump and leaves the spare shoe for the queued reply', (t) => {
  for (const side of [-1, 1] as const) {
    const ring = contactStage(t);
    const { pony, s, advance, draw } = ring;
    s.stop = 36;
    s.perks = ['beans'];
    s.mods = modsFor(s.perks);
    s.pony.beansAt = 8;
    const key = side === 1 ? 'R' : 'L';
    const tin = marchingSheep(s, 45 * STEP, side);
    tin.hard = true;
    tin.actor = 'officer';
    for (let i = 1; i <= 44; i++) {
      if (i === 1 || i === 17) advance(key);
      else if (i === 33) advance(side === 1 ? 'L' : 'R');
      else advance();
      draw();
    }
    const rump = pony.view.getChildByLabel('about-face', true);
    if (!rump) throw new Error('Missing backfire');
    assert.equal(rump.visible, true);
    const block = advance(key);
    assert.equal(block.find((e) => e.type === 'clang')?.side, side);
    draw();
    assert.equal(rump.visible, false);
    onBody(ring, tin);
    advance(key);
    while (s.step < 53) {
      draw();
      assert.equal(rump.visible, false);
      if (s.step <= 51) onBody(ring, tin);
      advance();
    }
    assert.equal(s.tally.hits, 0);
    assert.equal(pony.view.getChildByLabel('flying horseshoe', true), null);
    const result = advance();
    draw();
    assert.equal(result.find((e) => e.type === 'hit')?.uid, tin.uid);
    assert.equal(
      pony.view.getChildByLabel('flying horseshoe', true)?.visible,
      true,
    );
  }
});

void test('a forgiven empty kick without a physical clang lets the backfire finish', (t) => {
  const { pony, s, advance, draw } = contactStage(t);
  for (let i = 1; i <= 44; i++) {
    if (i === 1 || i === 17 || i === 33) advance('L');
    else advance();
    draw();
  }
  s.pony.excused[1] = s.time + 1;
  const kick = advance('R').find((e) => e.type === 'kick');
  draw();
  assert.deepEqual([kick?.grade, kick?.d], ['good', 0]);
  assert.equal(pony.view.getChildByLabel('about-face', true)?.visible, true);
});
