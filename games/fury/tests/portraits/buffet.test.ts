import { test } from 'node:test';
import assert from 'node:assert/strict';
import { hashSeed } from '../../../../packages/core/src/index';
import { ringsideAt } from '../../src/content/ringside';
import { createFury } from '../../src/sim/sim';
import { PHASE_TIME, STEP } from '../../src/sim/tuning';
import { stopArt } from '../../src/view/players/program';
import { headlinerPath } from '../../src/posters';
import { buffetAt } from '../../src/ui/matinee/buffet';
import { buffetTake, COFFEE_SECONDS } from '../../src/ui/matinee/break';
import { attachAt } from '../../src/ui/matinee/pose';
import { REEL } from '../../src/ui/matinee/take';
import { playButtons } from '../combat/entrants';
import { scoreboard, standsLayout } from '../controls/stand-fixture';
import { posterLines } from '../support/lettering';

// The poses share the title reel's units. This scene plays once in five seconds.
function pose(t: number) {
  return buffetTake((t * COFFEE_SECONDS) / REEL);
}

void test('the coffee meets Buttercup’s lip and the stolen doughnut travels from the other plate into two bites', () => {
  const pour = pose(1.25);
  assert.deepEqual(pour.cup, pour.lip);
  assert.ok(pour.pony.lid > 0.9);
  const snatch = pose(2.5);
  assert.deepEqual(snatch.dish, snatch.plate);
  assert.deepEqual(snatch.grab, snatch.dish);
  const carry = pose(2.8);
  assert.ok(carry.dish.x < snatch.plate.x && carry.dish.x > carry.lip.x);
  assert.deepEqual(carry.grab, carry.dish);
  const bite = pose(3.125);
  assert.deepEqual(bite.dish, bite.lip);
  assert.equal(bite.bites, 0);
  assert.ok(bite.pony.jaw > 0.55);
  assert.equal(pose(3.25).bites, 1);
  assert.equal(pose(3.625).bites, 2);
  assert.ok(pose(3.75).pony.jaw < bite.pony.jaw);
});

void test('Buttercup boots the lecturer clean out and the same sheep slides back with a whole doughnut', () => {
  assert.equal(pose(2).line, 'ETERNAL RECURRENCE.');
  assert.equal(pose(4.75).line, 'WE JUST DID THIS.');
  const contact = buffetTake(4);
  assert.deepEqual(contact.boot, attachAt(contact.lamb.head, -60, 16));
  assert.equal(contact.lamb.hit, 1);
  assert.equal(contact.line, null);
  const clear = pose(6.5);
  assert.ok(clear.lamb.head.x > 920);
  assert.ok(clear.plate.x > 802);
  const next = pose(6.8);
  assert.ok(next.lamb.head.x > 720);
  assert.equal(next.bites, 0);
  const returned = buffetTake(COFFEE_SECONDS);
  assert.equal(returned.line, 'FUCK. HE WAS RIGHT.');
  assert.deepEqual(returned.plate, pose(0).plate);
  assert.equal(returned.lamb.head.x, pose(0).lamb.head.x);
  assert.deepEqual(buffetTake(500), returned);
});

void test('endless and Daily put the coffee break only after level 39 and both boss sheets are already loaded there', () => {
  const pictures = [headlinerPath('popcorn'), headlinerPath('floss')];
  assert.deepEqual(pictures, [
    '/arcade/acts/concession.webp',
    '/arcade/acts/floss.webp',
  ]);
  for (const seed of [11, hashSeed('fury-daily:2026-12-20')]) {
    const start = createFury({ seed });
    const fight = createFury({
      seed,
      resume: { ...start.checkpoint, stop: 38 },
    });
    const { route } = fight;
    assert.deepEqual(
      [29, 37, 38, 39, 44].map((stop) => buffetAt(route, stop)),
      [false, false, true, false, false],
    );
    const present = stopArt(route, 38);

    for (const file of pictures) {
      assert.equal(present.has(file), true, file);
    }
  }
  assert.equal(buffetAt(['farm'], 38), false);
});

void test('the coffee break gives each line a turn and leaves the impact silent', () => {
  assert.deepEqual(
    [0, 2, 3.25, 4, 5].map((time) => buffetTake(time).line),
    [
      'NIETZSCHE AGAIN?',
      'ETERNAL RECURRENCE.',
      'WE JUST DID THIS.',
      null,
      'FUCK. HE WAS RIGHT.',
    ],
  );
});

for (const wait of [0, COFFEE_SECONDS]) {
  void test(`buying after ${wait} seconds of coffee leaves the road quiet and gives level 40 its own opening`, async (t) => {
    const start = createFury({ seed: 11 });
    const s = createFury({
      seed: 11,
      resume: { ...start.checkpoint, stop: 38 },
    });
    const { hud } = await scoreboard(t, s);
    const layout = standsLayout(320, 568);
    const lines = [...ringsideAt(38), ...ringsideAt(39)];
    const draw = (dt: number) => {
      hud.update(s, layout, dt);
      return posterLines(hud.view.children).find((row) =>
        lines.includes(row.text),
      )?.text;
    };
    s.phase = 'wave';
    assert.equal(draw(4), 'FUNERAL BUFFET.');
    s.phase = 'clear';
    assert.equal(draw(0), undefined);
    const clear = Math.round(PHASE_TIME.clear / STEP);
    for (let tick = 0; tick < clear; tick++) playButtons(s);
    assert.equal(s.phase, 'pick');
    const perk = s.offer[0];
    const delay = Math.round(wait / STEP);
    let behindTray = 0;
    let onRoad = 0;
    for (let tick = 0; tick < delay + 216; tick += 2) {
      if (tick === delay) playButtons(s, { pick: 0 });
      else playButtons(s);
      playButtons(s);
      const line = draw(2 * STEP);
      if (!line) continue;
      if (tick < delay) behindTray++;
      else onRoad++;
    }
    assert.deepEqual({ behindTray, onRoad }, { behindTray: 0, onRoad: 0 });
    assert.deepEqual([s.stop, s.phase, s.perks.at(-1)], [39, 'intro', perk]);
    assert.equal(draw(1), undefined);
    s.phase = 'wave';
    assert.equal(draw(2.75), undefined);
    assert.equal(draw(0.1), 'TOE TAG SAYS DEAD.');
  });
}

void test('Father Floss drinks from the rim while the glowing cigarette stays clear of his face', () => {
  for (let frame = 0; frame <= COFFEE_SECONDS * 24; frame++) {
    const t = (frame * REEL) / (COFFEE_SECONDS * 24);
    const { floss, ember } = pose(t);
    assert.ok(ember.x > floss.head.x + 69, 'smoke crosses the molar at ' + t);
    if (t >= 2.375 && t < 2.8) {
      const lip = attachAt(floss.head, -19, 21);
      const rim = attachAt(floss.cup, 39, 0);
      assert.ok(Math.hypot(rim.x - lip.x, rim.y - lip.y) < 0.01);
    }
  }
});
