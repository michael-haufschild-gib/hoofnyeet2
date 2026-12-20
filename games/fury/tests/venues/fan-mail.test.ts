import assert from 'node:assert/strict';
import test, { type TestContext } from 'node:test';
import { commandShow } from '../../src/sim/types/command';
import { fanMail, FAN_STOP } from '../../src/sim/types/footwork';
import { specialCharge } from '../../src/sim/combat/charge';
import { BlackBelt } from '../../src/view/specials/black-belt';
import { Rotor } from '../../src/view/specials/rotor';
import { marchingSheep, playButtons } from '../combat/entrants';
import { fenceSeats, standsLayout } from '../controls/stand-fixture';

async function house(t: TestContext, width = 320, height = 568) {
  const seats = await fenceSeats(t, 20);
  const { s, stage, row } = seats;
  stage.layout = standsLayout(width, height);
  s.tally.recent = ['LLRR.LL'];
  s.stop = FAN_STOP;
  row.arrive(s);
  return seats;
}

function find({ stage }: Awaited<ReturnType<typeof house>>, label: string) {
  const node = stage.decor.getChildByLabel(label, true);
  if (!node) throw new Error('Missing ' + label);
  return node;
}

void test('a checkpoint fan carries three stamps without using a banked seat or occupying the attack layer', async (t) => {
  const stage = await house(t);
  const { row, play, s, board, out } = stage;
  play();
  const fan = find(stage, 'fan mail');
  assert.equal(fan.visible, true);
  assert.equal(specialCharge(s), 20);
  assert.equal(board().length, 0);
  assert.equal(out().length, 0);
  assert.equal(stage.stage.fx.getChildByLabel('fan mail', true), null);
  assert.equal(
    fan.getChildrenByLabel('postage', true).filter((p) => p.visible).length,
    3,
  );
  s.stop--;
  row.arrive(s);
  play();
  assert.equal(fan.visible, false);
  s.stop++;
  row.arrive(s);
  play();
  assert.equal(fan.visible, true);
  assert.equal(
    stage.stage.decor.getChildrenByLabel('fan mail', true).length,
    1,
  );
});

void test('three paid repeats remove the stamps in order and retire the same volunteer without launching it', async (t) => {
  const stage = await house(t);
  const { s, play, until } = stage;
  play();
  const fan = find(stage, 'fan mail');
  for (const count of [2, 1, 0]) {
    s.tally.recent?.push('LLRR.LL');
    play();
    assert.equal(fanMail(s), count);
    assert.equal(
      fan.getChildrenByLabel('postage', true).filter((p) => p.visible).length,
      count,
    );
    assert.equal(find(stage, 'well done').visible, false);
  }
  until(s.step + 80);
  assert.equal(fan.visible, false);
  s.tally.recent?.push('LLRR.RR');
  play();
  assert.equal(fan.visible, true);
  assert.equal(
    fan.getChildrenByLabel('postage', true).filter((p) => p.visible).length,
    3,
  );
});

void test('an ordinary wound calls the fan home without a scorch or a flying thumb', async (t) => {
  const stage = await house(t);
  const { s, play, until } = stage;
  until(60);
  marchingSheep(s, s.time - 0.29, 1);
  const injury = play().find((e) => e.type === 'hurt');
  assert.equal(injury?.hearts, 2);
  assert.equal(injury?.fan, undefined);
  until(75);
  assert.equal(find(stage, 'well done').visible, false);
  assert.equal(find(stage, 'still your biggest fan').visible, false);
  until(160);
  assert.equal(find(stage, 'fan mail').visible, false);
});

async function rescue(
  t: TestContext,
  width: number,
  height: number,
  side: -1 | 1,
) {
  const stage = await house(t, width, height);
  const { s, play, until } = stage;
  const attacker = marchingSheep(s, 0.62, side);
  attacker.hard = true;
  attacker.riders = 5;
  until(65);
  const fan = find(stage, 'fan mail');
  const { layout } = stage.stage;
  const letter = find(stage, 'love letter');
  const at = letter.getGlobalPosition();
  assert.equal(Math.sign(fan.x), side);
  assert.ok(layout.cx + at.x * layout.zoom > 14);
  assert.ok(layout.cx + at.x * layout.zoom < width - 14);
  const clearance = layout.ground + at.y * layout.zoom - layout.board.bottom;
  assert.ok(fan.getBounds().maxY < -20);
  for (let i = 0; i < 60; i++) {
    const injury = play().find((e) => e.type === 'hurt');
    if (!injury) continue;
    assert.equal(injury.fan, true);
    assert.equal(injury.hearts, 2);
    break;
  }
  assert.equal(s.pony.hearts, 2);
  assert.equal(fanMail(s), 0);
  const contact = s.step;
  until(contact + 10);
  assert.equal(find(stage, 'well done').visible, true);
  assert.equal(Math.sign(fan.x), side);
  assert.ok(Math.abs(letter.getGlobalPosition().x - side * 68) < 24);
  until(contact + 32);
  assert.equal(find(stage, 'still your biggest fan').visible, true);
  const lift = fan.y;
  until(contact + 56);
  assert.ok(fan.y < lift - 25);
  assert.ok(side * fan.x > 155);
  const thumb = find(stage, 'still your biggest fan').getGlobalPosition();
  const thumbX = layout.cx + thumb.x * layout.zoom;
  until(contact + 120);
  assert.equal(fan.visible, false);
  assert.equal(specialCharge(s), 20);
  return { clearance, thumbX, hurts: s.tally.hurts };
}

void test('the left fan meets the helmet on a small phone and gives a scorched thumbs up on the way out', async (t) => {
  const { thumbX } = await rescue(t, 320, 568, -1);
  assert.ok(thumbX > 12 && thumbX < 140);
});

void test('the right fan keeps the letter clear of the short scoreboard and leaves the field after a save', async (t) => {
  const { clearance } = await rescue(t, 568, 320, 1);
  assert.ok(clearance > 5);
});

void test('the fan moves to the heavy lane on desktop and takes the extra hit once', async (t) => {
  const { hurts } = await rescue(t, 1280, 720, -1);
  assert.equal(hurts, 1);
});

void test('a fresh POWER gets a volunteer only on payment, keeps the gold and lets the active guard handle the next hit', async (t) => {
  const stage = await fenceSeats(t, 20);
  const { s, play, until } = stage;
  s.stop = FAN_STOP;
  s.grid.beat = 1 / 3;
  play('L');
  until(20);
  play('L');
  until(40);
  play('P');
  until(60);
  play('sDown', 'sUp');
  until(64);
  const launch = play().find((e) => e.type === 'special' && e.stage === 'fire');
  assert.equal(launch?.type, 'special');
  assert.equal(stage.stage.decor.getChildByLabel('fan mail', true), null);
  const first = marchingSheep(s, s.time - 0.29, -1);
  first.hard = true;
  const paid = play();
  assert.equal(paid.find((e) => e.type === 'footwork')?.code, 'LLRR.LL');
  assert.equal(fanMail(s), 3);
  const fan = find(stage, 'fan mail');
  assert.equal(fan.visible, true);
  until(65 + commandShow('LLRR.LL').ticks);
  assert.equal(s.meter.guard?.footwork?.code, 'LLRR.LL');
  const second = marchingSheep(s, s.time - 0.29, 1);
  second.hard = true;
  const cover = play().find((e) => e.type === 'bonk' && e.uid === second.uid);
  assert.equal(cover?.type === 'bonk' ? cover.guarded : undefined, 'covered');
  assert.equal(fanMail(s), 3);
  assert.equal(s.pony.hearts, 3);
  assert.equal(specialCharge(s), 20);
  assert.equal(find(stage, 'well done').visible, false);
  assert.equal(find(stage, 'still your biggest fan').visible, false);
});

void test('a saved hit between 12 Hz paints crosses the sign once and holds its pose through a pause', async (t) => {
  const fixture = await house(t);
  const { s, stage, row, art, until } = fixture;
  until(65);
  const rotor = new Rotor(stage, art);
  const belt = new BlackBelt(stage, art);
  const hit = marchingSheep(s, s.time - 0.27, -1);
  hit.hard = true;
  for (let n = 0; n < 10; n++) {
    const events = playButtons(s);
    row.read(s, events);
  }
  row.pose(s.time, rotor, belt);
  const fan = find(fixture, 'fan mail');
  const letter = find(fixture, 'love letter');
  assert.equal(find(fixture, 'well done').visible, true);
  assert.equal(Math.sign(fan.x), -1);
  const pose = letter.getGlobalPosition();
  assert.ok(Math.abs(pose.x + 68) < 24);
  row.pose(s.time, rotor, belt);
  assert.deepEqual(letter.getGlobalPosition(), pose);
  assert.equal(find(fixture, 'still your biggest fan').visible, false);
  row.arrive(s);
  row.pose(s.time, rotor, belt);
  assert.equal(fan.visible, false);
});
