import assert from 'node:assert/strict';
import test, { type TestContext } from 'node:test';
import { FOOTWORK_SOUNDS } from '../../src/audio/footwork';
import { createFury } from '../../src/sim/sim';
import { STEP } from '../../src/sim/tuning';
import type { FuryEvent } from '../../src/sim/types/types';
import { LiveFootwork } from '../../src/view/footwork/live';
import { FOOTWORK_PICTURES } from '../../src/view/footwork/pictures';
import { bankedAttack } from '../../src/view/specials/bank';
import { knockoutStage } from '../interval/knockout';
import { soundHall } from '../opening/sound-room';

const first = { code: 'LLRR.LLR', side: -1 } as const;
const boot = {
  type: 'special',
  stage: 'fire',
  id: 'orbital',
  footwork: first,
} as const;
const victim = {
  uid: 42,
  x: -200,
  y: 8,
  side: -1,
  kind: 'grunt',
  grade: 'good',
} as const;
const hit = {
  ...victim,
  type: 'hit',
  source: 'special',
  footwork: { ...first, strike: 0, order: 0 },
} as const;
const dead = {
  ...victim,
  type: 'kill',
  cause: 'special',
  actor: 'sheep',
  chain: 1,
  points: 40,
} as const;
const at = { x: -155, y: -56, h: 76 };
const cast = { where: (uid: number) => (uid === 42 ? at : null) };

async function live(t: TestContext) {
  const { art, stage } = await knockoutStage(t, false);
  await Promise.all(FOOTWORK_PICTURES.map((path) => art.load(path)));
  const { context, audio } = await soundHall(t);
  await audio.load(FOOTWORK_SOUNDS);
  const s = createFury({ seed: 11 });
  s.phase = 'wave';
  const show = new LiveFootwork(stage, art, audio);
  t.after(() => show.dispose());
  const part = (name: string) => {
    const found = stage.screen.getChildByLabel(name, true);
    if (!found) throw new Error('Missing ' + name);
    return found;
  };
  const step = (tick: number, ...events: FuryEvent[]) => {
    s.step = tick;
    s.time = tick * STEP;
    show.read(cast, s, events);
    show.pose(s, s.time);
  };
  return { s, stage, context, part, step, show };
}

void test('a live Boot of Justice samples the lit attacker once and keeps its kidney gag past the last hit', async (t) => {
  const { stage, part, step, context } = await live(t);
  step(200, boot);
  assert.equal(
    stage.screen.getChildIndex(part('Power moves')),
    stage.screen.getChildIndex(stage.overhead) + 1,
  );
  assert.deepEqual(
    context.started.map((n) => n.startAt),
    [0, 62 * STEP, 179 * STEP, 197 * STEP],
  );
  stage.world.rotation = 0.08;
  const expected = stage.world.toGlobal(at);
  step(379, hit, dead);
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
  const { s, part, step, context } = await live(t);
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

void test('an ordinary SPECIAL supersedes a live performance before its next strike', async (t) => {
  const { step, context, part, show, stage } = await live(t);
  step(500, boot);
  step(506, { type: 'special', stage: 'ready', id: 'copter' });
  assert.equal(part('Power moves').visible, true);
  step(520, { type: 'special', stage: 'fire', id: 'copter' });
  assert.equal(part('Power moves').visible, false);
  assert.equal(context.started.at(-1)?.stopAt, 0);
  show.dispose();
  assert.equal(stage.screen.getChildByLabel('Power moves'), null);
});
