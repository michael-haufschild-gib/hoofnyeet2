import assert from 'node:assert/strict';
import test, { type TestContext } from 'node:test';
import { FURY_CUES } from '../../src/audio/cues';
import { WAVES } from '../../src/sim/content/realms';
import { createFury } from '../../src/sim/sim';
import { STEP } from '../../src/sim/tuning';
import { FuryArt } from '../../src/view/art';
import { CastMember } from '../../src/view/players/member';
import { stepOnce } from '../support/fury-bot';

function see(body: CastMember['sprite'], name: string) {
  const prop = body.getChildByLabel(name, true);
  if (!prop) throw new Error('Missing ' + name);
  return prop;
}

function debut(t: TestContext, seed: number, span: number) {
  const s = createFury({ seed, route: ['farm', 'candy'] });
  s.phase = 'wave';
  s.wave = WAVES - 1;
  for (let ticks = 0; ticks < 60; ticks++) {
    stepOnce(s);
    if (s.enemies.some((a) => a.kind === 'boss')) break;
  }
  const e = s.enemies.find((a) => a.kind === 'boss');
  if (!e || e.path.type !== 'arc') throw new Error('No entrance');
  assert.equal(e.actor, 'baler');
  const art = new FuryArt();
  const ticket = new CastMember(art, s, e, false);
  const body = ticket.sprite;
  const seconds = e.path.span;
  const start = e.born;
  const play = (portion: number) => {
    const time = start + seconds * portion;
    while (s.time + STEP <= time) stepOnce(s);
    ticket.place(s, e, time, span);
  };
  t.after(() => {
    if (!body.destroyed) body.destroy({ children: true });
    ticket.shadow.destroy({ context: true });
    art.dispose();
  });
  play(0);
  return { s, e, play, body };
}

void test('Combine drives in through the edge and slams on the brakes before both victims go in', (t) => {
  for (const span of [290, 580]) {
    const { body, play } = debut(t, 11, span);
    const tyre = see(body, 'wheel');
    const start = tyre.rotation;
    assert.ok(Math.abs(body.x) > span + 130);
    play(0.32);
    assert.ok(Math.abs(body.x) < span - 60);
    assert.ok(Math.abs(body.y - body.pivot.y * body.scale.y) < 10);
    assert.ok(Math.abs(tyre.rotation - start) > 1.8);
  }
});

void test('the mill turns against two bleating sheep, spits fleece and innards, then pitches the panicking egg', (t) => {
  const { s, e, body, play } = debut(t, 11, 290);
  const mill = see(body, 'mill');
  const teeth = see(mill, 'grinder');
  const first = see(mill, 'mutton');
  const second = see(mill, 'seconds');
  const jaws = see(first, 'face');
  const loaded = see(body, 'loaded');
  play(0.3);
  const start = first.x;
  const panic = jaws.rotation;
  const roller = teeth.y;
  assert.equal(loaded.visible, false);
  assert.equal(first.visible, true);
  assert.equal(second.visible, true);
  play(0.43);
  assert.ok(first.x > start + 26);
  assert.notEqual(jaws.rotation, panic);
  assert.notEqual(teeth.y, roller);
  const next = second.x;
  play(0.55);
  assert.equal(first.visible, false);
  assert.ok(second.x > next + 10);
  assert.equal(see(mill, 'flying wool').visible, true);
  play(0.73);
  assert.equal(second.visible, false);
  assert.equal(see(mill, 'flying heart').visible, true);
  assert.equal(s.tally.kills, 0);
  assert.equal(s.enemies.length, 1);
  play(1);
  assert.equal(loaded.visible, true);
  assert.equal(see(mill, 'lunch').visible, false);
  while ((s.step + 1) * STEP < e.next) stepOnce(s);
  const shot = stepOnce(s).find((ev) => ev.type === 'shot');
  assert.equal(shot?.owner, e.uid);
  assert.equal(s.enemies.find((a) => a.owner === e.uid)?.actor, 'panicEgg');
  body.destroy({ children: true });
  assert.equal(jaws.destroyed, true);
  assert.equal(teeth.destroyed, true);
});

void test('the first two bites sound on the actual roller bites and stop if someone blows up the machine', (t) => {
  const { s, e } = debut(t, 11, 290);
  if (e.path.type !== 'arc') throw new Error('No three-beat entry');
  const { at, span } = e.path;
  const due = FURY_CUES.ahead?.(s, at + span * 0.4, at + span * 0.7);
  assert.deepEqual(
    due?.map((c) => [c.cue, c.atS]),
    [
      ['chipper-squish', at + span * 0.454],
      ['chipper-wet', at + (span * 0.664 - 0.045)],
    ],
  );
  s.enemies.length = 0;
  assert.deepEqual(FURY_CUES.ahead?.(s, at, at + span), []);
});

void test('the heart from the second sheep arcs outside the scowl for both entrance directions', (t) => {
  for (const [seed, span] of [
    [11, 290],
    [12, 418],
  ] as const) {
    const { body, play } = debut(t, seed, span);
    const face = see(body, 'temper');
    const heart = see(body, 'flying heart');
    for (const p of [0.73, 0.75, 0.77, 0.79, 0.81]) {
      play(p);
      assert.equal(heart.visible, true);
      const { x, y } = face.toLocal({ x: 0, y: 0 }, heart);
      const distance = Math.hypot(x, y);
      assert.ok(
        distance > 80,
        'Heart hidden behind scowl at ' + p + ' (' + distance + ')',
      );
    }
    play(1);
    assert.equal(see(body, 'lunch').visible, false);
  }
});
