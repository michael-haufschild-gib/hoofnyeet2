import assert from 'node:assert/strict';
import test, { type TestContext } from 'node:test';
import type { FuryAction } from '../../src/sim/def';
import { STEP } from '../../src/sim/tuning';
import { COUNTER_FLIGHT } from '../../src/view/headliners/counter';
import { headlinerPath } from '../../src/view/players/program';
import { CONTACT_TIME } from '../../src/view/pony/strike';
import { fitLayout } from '../../src/view/stage';
import { playButtons } from '../combat/entrants';
import { bossBout } from '../combat/late-cast';
import { rehearseClimax } from '../convoy/press-stage';
import { findPerformer } from '../headliners/rehearsal';
import { knockoutScreen } from '../interval/knockout';
import { perfectBot } from '../support/fury-bot';
import { letteringCanvas } from '../support/lettering';
import { theatre } from '../support/theatre';

const flight = Math.round((CONTACT_TIME + COUNTER_FLIGHT) / STEP);

async function trial(t: TestContext, level: number, seed: number) {
  letteringCanvas(t);
  const { s, host } = bossBout(level - 1, seed);
  assert.equal(host.actor, 'brenda');
  const rig = rehearseClimax(t, s, 290);
  theatre(t, 864, 576);
  await rig.art.load(headlinerPath('brenda'));
  const { show, cast, dispatch, draw } = rig;
  show.stage.layout = fitLayout(knockoutScreen(320, 568));
  draw();
  const body = cast.headliner(host.uid);
  if (!body) throw new Error('Missing Brenda');
  const part = (name: string) => findPerformer(body, name);
  const deed = part('deed');
  const seal = part('wax seal');
  const signed = part('signed in blood');
  const breast = part('brood');
  const at = () => deed.toGlobal({ x: 0, y: 0 });
  const pin = () => breast.toLocal({ x: 0, y: 0 }, seal);
  const returns: number[] = [];
  const origin = s.step;
  function through(tick: number, rate = 4, waitForReturn = false) {
    while (s.step - origin < tick && s.phase === 'boss') {
      const actions: FuryAction[] = [];
      // Give the first blow on the washer time to recover. Mashing again
      // buffers a Good that breaks the egg before it can be sent back.
      perfectBot(s, (a) => {
        if (a === 'L' && s.pony.locks[-1] > s.time) return;
        if (a === 'R' && s.pony.locks[1] > s.time) return;
        actions.push(a);
      });
      const ev = playButtons(s, ...actions);
      dispatch(ev);
      const now = s.step - origin;
      for (const event of ev)
        if (
          event.type === 'hit' &&
          event.uid === host.uid &&
          event.returned !== undefined
        )
          returns.push(now);
      if (now === tick || now % rate === 0) draw();
      if (waitForReturn && returns.length) return;
    }
  }
  return {
    ...rig,
    body,
    part,
    at,
    pin,
    deed,
    seal,
    signed,
    through,
    returns,
    host,
  };
}

void test('Brenda brings the signed farm into the narrow ring after the lamb and keeps it clear while winding up her dislodged egg', async (t) => {
  const { through, deed, seal, signed, at, part, show, host } = await trial(
    t,
    84,
    11,
  );
  through(75);
  assert.equal(seal.visible, true);
  assert.equal(signed.visible, true);
  assert.equal(seal.parent, deed);
  through(120);
  assert.equal(part('loaded').visible, false);
  assert.ok(Math.abs(at().x) + 47 < show.stage.layout.span);
  const eye = part('beak').toGlobal({ x: -14, y: -40 });
  assert.ok(at().y - eye.y > 58);
  through(180);
  assert.equal(host.bout?.kind, 'box');
  assert.equal(part('loaded').visible, false);
  assert.ok(Math.abs(at().x) + 47 < show.stage.layout.span);
  through(320);
  assert.equal(host.bout?.dislodged, true);
  assert.equal(part('loaded').visible, true);
  assert.ok(Math.abs(at().x) + 47 < show.stage.layout.span);
  assert.equal(seal.x, -2);
  assert.equal(seal.y, 23);
});

async function inspectReturn(
  t: TestContext,
  level: number,
  seed: number,
  rate: number,
) {
  const { through, seal, pin, deed, signed, returns, host, show, draw } =
    await trial(t, level, seed);
  through(423, rate, true);
  const first = returns[0];
  if (!first) throw new Error('Missing reflected egg');
  assert.equal(first, level === 84 ? 422 : 423);
  through(first + flight - 1, rate);
  assert.deepEqual([seal.x, seal.y, signed.visible], [-2, 23, true]);
  through(first + flight + 20, rate);
  assert.ok(seal.y < 0);
  assert.equal(signed.visible, false);
  through(first + flight + 52, rate);
  const landing = pin();
  assert.ok(Math.hypot(landing.x + 55, landing.y - 4) < 2);
  assert.equal(seal.parent, deed);
  const same = pin();
  draw();
  assert.deepEqual(pin(), same);
  show.stage.layout = fitLayout(knockoutScreen(568, 320));
  through(first + flight + 126, rate);
  assert.ok(Math.hypot(pin().x + 55, pin().y - 4) < 2);
  return host.side;
}

void test('a right side counter on level 84 springs one heart from the paper onto the bow after the actual egg flight', async (t) => {
  assert.equal(await inspectReturn(t, 84, 11, 4), 1);
});

void test('Brenda keeps the transferred seal across a short-phone turn in the opposite stance at twelve frames per second', async (t) => {
  assert.equal(await inspectReturn(t, 36, 11, 10), -1);
});
