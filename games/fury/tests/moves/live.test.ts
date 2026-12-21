import assert from 'node:assert/strict';
import test from 'node:test';
import { bootContact, liveCommand } from './fixture';
import { STEP } from '../../src/sim/tuning';
import {
  expireSpecial,
  fireSpecial,
  specialEndTick,
} from '../../src/sim/combat/special';
import { Banner } from '../../src/view/banner';
import { letteringCanvas, posterLines } from '../support/lettering';
import { pressLane } from '../../src/view/headliners/press';
import { bankedAttack } from '../../src/view/specials/bank';
import { BeltGravity } from '../../src/view/controls/gravity';
import { marchingSheep } from '../combat/entrants';
import { bossBout } from '../combat/late-cast';
import { knockoutScreen } from '../interval/knockout';

const { first, boot, hit, dead, at } = bootContact;

void test('the barbecue keeps queued headlines off its last rib after protection ends and frees the sky at exit', async (t) => {
  letteringCanvas(t);
  const { s, step, stage, show } = await liveCommand(t, at);
  const banner = new Banner();
  t.after(() => banner.view.destroy({ children: true }));
  banner.performance = show;
  const mark = { code: 'LRXLL.RX', side: -1 } as const;
  marchingSheep(s, 5, -1);
  fireSpecial(s, 0, mark);
  const move = s.meter.special;
  if (!move) assert.fail('Missing barbecue');
  step(0, ...s.events);
  step(251, { ...hit, footwork: { ...mark, strike: 0, order: 0 } }, dead);
  step(specialEndTick(move));
  expireSpecial(s);
  assert.equal(s.meter.guard?.footwork?.code, mark.code);
  banner.queue({ title: 'MADNESS ×9', span: 1.5 });
  step(251 + 145);
  expireSpecial(s);
  assert.equal(s.meter.guard, undefined);
  banner.update(s, stage.layout, STEP);
  assert.equal(banner.speaking, false);
  step(251 + 211);
  banner.update(s, stage.layout, STEP);
  assert.equal(posterLines(banner.view.children)[0]?.text, 'MADNESS ×9');
  assert.equal(banner.speaking, true);
});

void test('a live Boot of Justice samples the lit attacker once and keeps its kidney gag past the last hit', async (t) => {
  const { stage, part, step, context, frames } = await liveCommand(t, at);
  step(200, boot);
  assert.equal(part('Power moves').parent, stage.actors);
  assert.ok(part('Power moves').zIndex < 14);
  frames.ms += 60 * STEP * 1000;
  step(260);
  frames.ms += 110 * STEP * 1000;
  step(370);
  const onsets = () =>
    context.started.map((n) =>
      Math.round((n.startAt ?? -1) * context.sampleRate),
    );
  const sample = (tick: number) => Math.round(tick * STEP * context.sampleRate);
  assert.deepEqual(onsets(), [0, 62, 179].map(sample));
  stage.world.rotation = 0.08;
  const expected = stage.world.toGlobal(at);
  frames.ms += 9 * STEP * 1000;
  step(379, hit, dead);
  assert.deepEqual(onsets(), [0, 62, 179, 197].map(sample));
  const body = part('defendant 1');
  assert.equal(body.visible, true);
  const center = body.getGlobalPosition();
  assert.ok(Math.abs(center.x - expected.x) < 0.01);
  assert.ok(Math.abs(center.y - expected.y) < 0.01);
  step(446);
  assert.equal(part('kidney 1').visible, true);
  step(488);
  assert.equal(part('Power moves').visible, false);
});

void test('live commands never borrow a surviving boss or set off the waiting laser or a delayed recording on death', async (t) => {
  const { s, part, step, context } = await liveCommand(t, at);
  s.meter.special = {
    id: 'orbital',
    footwork: first,
    startTick: 200,
    atHit: 3,
    caught: [],
  };
  step(200, boot);
  assert.equal(bankedAttack(s), undefined);
  step(379, { ...hit, kind: 'boss' });
  assert.equal(part('defendant 1').visible, false);
  assert.equal(part('contact 1').visible, true);
  s.phase = 'dead';
  step(380);
  assert.equal(part('Power moves').visible, false);
  assert.equal(
    context.started.filter((voice) => voice.stopAt === null).length,
    0,
  );
  s.meter.special = { id: 'orbital', startTick: 400, atHit: 4, caught: [] };
  assert.equal(bankedAttack(s)?.id, 'orbital');
});

void test('a fresh ordinary SPECIAL leaves the next earned POWER strike and its recorded cue intact', async (t) => {
  const { step, context, part, show, stage } = await liveCommand(t, at);
  step(500, boot);
  step(506, { type: 'special', stage: 'ready', id: 'copter' });
  assert.equal(part('Power moves').visible, true);
  step(520, { type: 'special', stage: 'fire', id: 'copter' });
  assert.equal(part('Power moves').visible, true);
  assert.equal(context.started.at(-1)?.stopAt, null);
  step(679, hit, dead);
  assert.equal(part('defendant 1').visible, true);
  show.dispose();
  assert.equal(stage.actors.getChildByLabel('Power moves'), null);
});

void test('a command crossing the Yolk Belt flip catches an inverted attacker at full height and carries the body up with the set', async (t) => {
  const { stage, part, step } = await liveCommand(t, at);
  stage.frame(0, 0);
  step(0, boot);
  stage.layout.roof = 108;
  stage.frame(0, 0);
  step(70);
  step(179, hit, dead);
  const body = part('defendant 1');
  const center = body.getGlobalPosition();
  const { cx, zoom } = stage.layout;
  assert.ok(Math.abs(center.x - (cx + at.x * zoom)) < 0.01);
  assert.ok(Math.abs(center.y - (108 - at.y * zoom)) < 0.01);
  assert.ok(body.getGlobalTransform().d < 0);
  stage.layout.roof = 90;
  stage.frame(0, 0);
  step(179);
  assert.ok(Math.abs(body.getGlobalPosition().y - (90 - at.y * zoom)) < 0.01);
});

void test('a victim already under the boot stays attached as a notched ceiling widens the camera and the phone turns', async (t) => {
  const { stage, part, step } = await liveCommand(t, at);
  const { s } = bossBout(28);
  const gravity = new BeltGravity('full');
  const narrow = knockoutScreen(568, 320);
  narrow.safe.bottom = 21;
  stage.resize(narrow);
  stage.frame(0, 0);
  step(0, boot);
  step(179, hit, dead);
  const body = part('defendant 1');
  const inspect = () => {
    gravity.place(stage.layout, s);
    stage.frame(0, 0);
    step(179);
    const expected = stage.world.toGlobal(at);
    const actual = body.getGlobalPosition();
    assert.ok(Math.abs(actual.x - expected.x) < 0.01);
    assert.ok(Math.abs(actual.y - expected.y) < 0.01);
  };
  inspect();
  stage.resize(knockoutScreen(320, 568));
  inspect();
  stage.resize(narrow);
  inspect();
});

void test('a winning boot peels to its own side during the portrait press while the floor stays planted', async (t) => {
  const { stage, s, part, step } = await liveCommand(t, at);
  for (const side of [-1, 1] as const) {
    s.phase = 'boss';
    step(200, { ...boot, footwork: { ...first, side } });
    step(
      379,
      { ...hit, side, footwork: { ...first, side, strike: 0, order: 0 } },
      { ...dead, side },
    );
    const floor = part('floor cracks').getGlobalPosition();
    s.meter.guard = { atHit: 12, untilTick: 499, footwork: { ...first, side } };
    stage.closeUp(0, -148, 36, pressLane(s));
    assert.equal(stage.pressCorner, side);
    s.phase = 'clear';
    s.since = s.time;
    step(433);
    const sole = part('rubber sole').getGlobalPosition();
    assert.ok((sole.x - 160) * side > 78);
    assert.ok(sole.y < 130);
    for (const label of ['kidney 1', 'kidney 2']) {
      const organ = part(label);
      const { x, y } = organ.getGlobalPosition();
      assert.ok(organ.visible && x > 0 && x < 320 && y < 150);
      assert.ok((x - 160) * side > 35);
    }
    assert.deepEqual(part('floor cracks').getGlobalPosition(), floor);
    step(483);
    assert.equal(part('Power moves').visible, false);
  }
});

void test('a command can borrow the factory lamb but leaves the planet and visiting Baron to their own boss knockouts', async (t) => {
  const { s, step, part, show, art, cast } = await liveCommand(t, at);
  for (const stop of [25, 26]) {
    s.stop = stop;
    s.phase = 'boss';
    await art.prepareStop(s.route, s.stop);
    for (const actor of ['sugar', 'boiledOrb'] as const) {
      const kind = actor === 'sugar' ? 'boss' : 'shot';
      step(200, boot);
      step(379, { ...hit, kind }, { ...dead, actor, kind });
      const face = part('defendant 1');
      const expected =
        stop === 26
          ? art.actor(actor)
          : actor === 'sugar'
            ? art.cutout('orbital', 12)
            : art.cutout('paddock', 3);
      assert.equal(cast.portrait(s, { actor, uid: dead.uid }), expected);
      assert.equal(part('contact 1').visible, true);
      assert.equal(face.visible, kind === 'shot');
      assert.equal(cast.blows.carried.has(dead.uid), kind === 'shot');
      if (kind === 'shot')
        assert.ok(
          'texture' in face && face.texture === expected,
          actor + ' at ' + stop,
        );
      show.stop();
    }
  }
});
