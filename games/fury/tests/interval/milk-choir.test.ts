import test from 'node:test';
import assert from 'node:assert/strict';
import { FURY_CUES } from '../../src/audio/cues';
import { SPECIAL_TICKS } from '../../src/sim/combat/special';
import { STEP } from '../../src/sim/tuning';
import { Player } from '../../src/view/players/player';
import { fenceSeats } from '../controls/stand-fixture';
import { marchingSheep } from '../combat/entrants';

void test('Holy Cow opens four rising mouths on the two original sheep before squeezing them into a single carton', async (t) => {
  const { row, s, art, play, stage, until, heard } = await fenceSeats(
    t,
    10,
    26,
  );
  await art.prepareStop(s.route, 0);
  const a = marchingSheep(s, -0.1, 1);
  const b = marchingSheep(s, -0.1, -1);
  play('S');
  assert.equal(s.meter.special?.id, 'bovine');
  const stare = stage.decor.getChildrenByLabel('vacant stare', true);
  const loud = stage.decor.getChildrenByLabel('higher moo', true);
  assert.equal(stare.length, 2);
  assert.equal(stage.decor.getChildrenByLabel('choir carton', true).length, 1);
  until(7);
  const bodies = [a, b].map((e) => {
    const player = new Player('sheep', art);
    assert.equal(
      row.carry(e.uid, {
        x: e.side * 89,
        y: -47,
        width: 94,
        height: 101,
        flip: 1,
        texture: art.actor('sheep'),
        blood: 0xaa0100,
        player,
      }),
      true,
    );
    return player.view;
  });
  until(16);
  assert.equal(stare.filter((face) => face.visible).length, 1);
  assert.equal(loud.filter((face) => face.visible).length, 1);
  until(60);
  const notes = ['moo-verse', 'moo-third', 'moo-fifth', 'moo-octave'] as const;
  assert.deepEqual(heard, notes);
  assert.deepEqual(
    notes.map((note) => FURY_CUES.named[note].rate),
    [
      [0.8, 0.8],
      [1, 1],
      [1.2, 1.2],
      [1.6, 1.6],
    ],
  );
  const box = stage.decor.getChildByLabel('choir carton', true);
  const lid = stage.decor.getChildByLabel('hinged lid', true);
  if (!box || !lid) throw new Error('carton missing');
  assert.equal(box.visible, false);
  until(100);
  assert.ok(box.visible && lid.rotation >= 1.5);
  assert.ok(bodies.every((body) => Math.abs(body.x) > 100));
  until(135);
  assert.ok(bodies.every((body) => Math.abs(body.x - box.x) < 6));
  assert.ok(bodies.every((body) => body.scale.x < 0.14));
  until(141);
  assert.deepEqual(heard, [...notes, 'crimp']);
  assert.ok(lid.rotation < 0.17);
  until(1 + SPECIAL_TICKS.bovine);
  assert.equal(box.destroyed, true);
  assert.deepEqual(
    bodies.map((body) => body.destroyed),
    [true, true],
  );
});

void test('the cow head tracks a survivor without claiming a later ordinary kill and clears on retry', async (t) => {
  const { row, s, art, play, stage, until, cast, heard } = await fenceSeats(
    t,
    10,
    26,
  );
  await art.prepareStop(s.route, 0);
  const e = marchingSheep(s, -0.1, 1);
  e.hp = 4;
  cast.update(s, s.time, STEP, stage.layout.span);
  play('S');
  const head = stage.fx.getChildByLabel('moo virus', true);
  if (!head) throw new Error('mask missing');
  const x = head.x;
  for (let i = 0; i < 16; i++) {
    cast.update(s, s.time, STEP, stage.layout.span);
    play();
  }
  assert.ok(Math.abs(head.x - x) > 4);
  assert.equal(e.hp, 2);
  const body = cast.take(e.uid, true);
  if (!body) throw new Error('surviving sheep lost');
  assert.equal(row.carry(e.uid, body), false);
  body.player?.view.destroy({ children: true });
  row.arrive(s);
  assert.equal(head.destroyed, true);
  until(158);
  assert.deepEqual(heard, ['moo-verse']);
});

void test('an empty Holy Cow sweep leaves the emergency refund and the soundtrack untouched', async (t) => {
  const { s, stage, play, until, heard } = await fenceSeats(t, 10, 26);
  play('S');
  until(1 + SPECIAL_TICKS.bovine);
  assert.equal(s.tally.lastSpecial?.uses, 26);
  assert.deepEqual(heard, []);
  assert.equal(stage.decor.getChildByLabel('choir carton', true), null);
});
