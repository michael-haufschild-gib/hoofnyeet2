import assert from 'node:assert/strict';
import test from 'node:test';
import { stateHash } from '../../../../packages/core/src/index';
import type { SpecialAttack } from '../../src/sim/types/special';
import { StrikeTarget } from '../../src/view/footwork/target';
import { Docket } from '../../src/view/footwork/court/docket';
import { marchingSheep } from '../combat/entrants';
import { bootContact, liveCommand } from '../moves/fixture';

const { first } = bootContact;
function bootAt(startTick: number): SpecialAttack {
  return { id: 'orbital', footwork: first, startTick, atHit: 1, caught: [] };
}
void test('an active boot follows only its nearest eligible target even when a second command starts', async (t) => {
  const { s, cast, stage } = await liveCommand(t, null);
  const lead = marchingSheep(s, 1, -1);
  const spare = marchingSheep(s, 2, -1);
  const opposite = marchingSheep(s, 1, 1);
  lead.d = 100;
  spare.d = 204;
  opposite.d = 63;
  const move = bootAt(0);
  s.meter.backing = [move];
  s.meter.special = { ...bootAt(100), footwork: { code: 'LLRR.RR', side: -1 } };
  const aim = new StrikeTarget(cast, move);
  const layout = stage.layout;
  s.step = 138;
  const grid = aim.screen(s, layout);
  assert.equal(grid.lead?.strike, -1);
  s.step = 139;
  assert.equal(aim.screen(s, layout).lead?.strike, -1);
  cast.update(s, 0.38, 0, layout.span);
  const near = cast.where(lead.uid);
  const far = cast.where(spare.uid);
  if (!near || !far) assert.fail('Expected both contenders in the cast');
  const hash = stateHash(s);
  assert.equal(aim.screen(s, layout), grid);
  assert.deepEqual(grid.lead, { strike: 0, ...near });
  assert.equal(stateHash(s), hash);
  move.caught.push(lead.uid);
  s.step = 177;
  assert.deepEqual(aim.screen(s, layout).lead, { strike: 0, ...far });
  spare.d = 391;
  s.step = 178;
  assert.equal(aim.screen(s, layout).lead?.strike, -1);
  spare.d = 100;
  s.step = 179;
  assert.equal(aim.screen(s, layout).lead?.strike, -1);
});

void test('a late switch of victims overrides the wind-up and carries only the recorded face through a phone turn', async (t) => {
  const { art } = await liveCommand(t, null);
  const set = new Docket(art);
  t.after(() => set.stage.destroy({ children: true, context: true }));
  const guest = set.defendants[0];
  if (!guest) assert.fail('Missing witness');
  guest.book(0, { side: -1, tick: 46, count: 1, reach: 177 }, 0);
  const grid = {
    zoom: 0.6,
    ground: 392,
    lead: { strike: 0, x: 147, y: -62, h: 95 },
  };
  set.place(360, 600, 0.6, -1, grid);
  const point = set.aim(0);
  if (!point) assert.fail('Expected an aiming point on the entering suspect');
  assert.deepEqual([point.x, Math.round(point.y), point.tall], [-147, 171, 95]);
  assert.equal(set.held(0), false);
  guest.seat(243, 359, 64.8, art.actor('sheep'));
  guest.mark(46, 360, 600, 0.6, -1, grid);
  assert.equal(set.aim(0), guest);
  assert.equal(set.held(0), true);
  assert.deepEqual(
    [guest.x, guest.y, guest.tall].map(Math.round),
    [-105, 178, 108],
  );
  const wide = { zoom: 0.72, ground: 325 };
  set.place(850, 475, 1, -1, wide);
  guest.mark(46, 850, 475, 1, -1, wide);
  assert.ok(Math.abs(guest.x + 75.6) < 0.01);
  assert.ok(Math.abs(guest.y - 85.9) < 0.01);
  assert.ok(Math.abs(guest.tall - 77.76) < 0.01);
  guest.clear();
  assert.equal(set.held(0), false);
  assert.equal(set.aim(0), undefined);
});
