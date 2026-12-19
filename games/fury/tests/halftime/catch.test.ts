import assert from 'node:assert/strict';
import test, { type TestContext } from 'node:test';
import { STEP, STRIKE } from '../../src/sim/tuning';
import { marchingSheep } from '../combat/entrants';
import { shoeTip } from '../rigs/shoe-tip';
import { contactStage } from '../support/contacts';

type Bank = 'piggy' | 'biggles' | 'brunnhilde';

function catchBank(
  t: TestContext,
  actor: Bank,
  gap: number,
  mode: 'toss' | 'ground' | 'fast',
) {
  const { s, actors, cast, draw, advance, pony } = contactStage(t);
  s.stop = 3;
  const last = mode !== 'toss';
  s.grid.beat = mode === 'fast' ? 0.28 : 60 / 168;
  const bank = marchingSheep(s, STEP, 1);
  bank.actor = actor;
  bank.kind = 'pinata';
  bank.flips = last ? 1 : 2;
  draw();
  const body = actors.getChildByLabel(actor);
  if (!body) assert.fail('Missing bank');
  t.after(() => body.destroy({ children: true }));
  const first = advance('R');
  assert.equal(first.find((ev) => ev.type === 'flip')?.coins, 3);
  if (bank.path.type !== 'arc') assert.fail('No toss');
  const air = bank.path.span / STEP;
  const catchAt =
    mode === 'ground'
      ? Math.ceil(air) + 3
      : Math.ceil(air * (mode === 'fast' ? 0.86 : 0.94));
  draw();
  for (let tick = 1; tick < catchAt; tick++) {
    advance();
    if (tick <= catchAt - gap) draw();
  }
  const incoming = [body.y, body.rotation];
  const events = advance('L');
  const hit = events.find((ev) => ev.type === 'hit');
  assert.equal(hit?.uid, bank.uid);
  assert.equal(hit?.side, -1);
  if (mode === 'ground') assert.equal(hit?.y, 0);
  else assert.ok(hit && hit.y > 0);
  if (last) {
    assert.equal(events.find((ev) => ev.type === 'kill')?.uid, bank.uid);
  } else {
    assert.equal(events.find((ev) => ev.type === 'flip')?.coins, 3);
  }
  draw();
  if (gap === 1) assert.deepEqual([body.y, body.rotation], incoming);
  const mark = cast.blows.point(bank.uid);
  if (!mark) assert.fail('Missing contact');
  const heel = shoeTip(pony, -1);
  assert.ok(Math.hypot(heel.x - mark.x, heel.y - mark.y) < 0.01);
  const contact = [
    mark.x,
    mark.y,
    body.x,
    body.y,
    body.rotation,
    body.scale.x,
  ] as const;
  for (let i = 0; i < 7; i++) advance();
  draw();
  assert.equal(cast.where(bank.uid) === null, last);
  assert.equal(s.tally.coins, last ? 13 : 6);
  return contact;
}

void test('a frame gap over the apex puts the left hoof on each descending bank before the next toss', (t) => {
  for (const actor of ['piggy', 'biggles', 'brunnhilde'] as const) {
    const normal = catchBank(t, actor, 1, 'toss');
    assert.ok(normal[2] < normal[0] && normal[0] < 0);
    assert.deepEqual(catchBank(t, actor, 29, 'toss'), normal);
  }
});

void test('a bank that lands between draws pays once from the grounded catch after the full contact hold', (t) => {
  const normal = catchBank(t, 'piggy', 1, 'ground');
  assert.ok(normal[0] < 0 && normal[1] > -STRIKE);
  assert.deepEqual(catchBank(t, 'piggy', 18, 'ground'), normal);
  assert.deepEqual(catchBank(t, 'piggy', 29, 'ground'), normal);
});

void test('Biggles can finish a short flight between two frames and cash out on the far hoof', (t) => {
  const normal = catchBank(t, 'biggles', 1, 'fast');
  assert.deepEqual(catchBank(t, 'biggles', 29, 'fast'), normal);
});

function pushedBack(t: TestContext, gap: number) {
  const { s, cast, advance, draw } = contactStage(t);
  const bank = marchingSheep(s, STEP, 1);
  bank.actor = 'biggles';
  bank.kind = 'pinata';
  bank.flips = 2;
  const sheep = marchingSheep(s, STEP, 1);
  draw();
  const first = advance('R');
  assert.equal(first.find((ev) => ev.type === 'hit')?.uid, sheep.uid);
  assert.ok(bank.at > s.time);
  draw();
  const kickAt = Math.round(bank.at / STEP);
  while (s.step < kickAt - 1) {
    advance();
    if (s.step <= kickAt - gap) draw();
  }
  const second = advance('R');
  assert.equal(second.find((ev) => ev.type === 'flip')?.uid, bank.uid);
  draw();
  assert.equal(cast.where(sheep.uid), null);
  return cast.blows.point(bank.uid);
}

void test('a sheep kicked in front of Biggles buys the same grounded catch when the shove lands between draws', (t) => {
  const normal = pushedBack(t, 1);
  assert.ok(normal && normal.x > 0);
  assert.deepEqual(pushedBack(t, 18), normal);
});
