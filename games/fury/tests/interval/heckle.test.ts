import assert from 'node:assert/strict';
import test, { type TestContext } from 'node:test';
import { placeEnemy } from '../../src/sim/combat/paths';
import { Litter } from '../../src/view/arena/litter';
import { FuryArt } from '../../src/view/art';
import { CastView } from '../../src/view/cast';
import { stagePin } from '../../src/view/openers/first/cameo';
import { chargedWave, marchingSheep } from '../combat/entrants';
import { letteringCanvas } from '../support/lettering';

function debate(t: TestContext) {
  letteringCanvas(t);
  const lane = new Litter().view;
  const floor = new Litter().view;
  const art = new FuryArt();
  const cast = new CastView(lane, floor, art);
  t.after(() => {
    cast.clear();
    lane.destroy({ children: true });
    floor.destroy({ children: true });
    art.dispose();
  });
  const s = chargedWave();
  const draw = (time: number) => {
    for (const e of s.enemies) placeEnemy(e, time);
    const dt = time - s.time;
    s.time = time;
    cast.update(s, time, dt, 290);
  };
  return { s, cast, lane, draw };
}

void test('two simultaneous hecklers share one balloon and only the speaker gets a reply on the 320 px lane', (t) => {
  const { s, lane, cast, draw } = debate(t);
  const left = marchingSheep(s, 1, -1);
  left.actor = 'moderator';
  const right = marchingSheep(s, 1, 1);
  right.actor = 'podfather';
  draw(0.28);
  draw(0.41);
  const mouth = stagePin(lane, 'heckle');
  assert.equal(mouth.visible, true);
  assert.ok(mouth.x > -200 && mouth.x < -80);
  assert.equal(cast.soapbox.retort(left.uid), 'M’TEETH!');
  assert.equal(cast.soapbox.retort(right.uid), undefined);
  s.enemies.splice(0, 1);
  draw(0.43);
  assert.equal(mouth.visible, false);
  assert.equal(cast.soapbox.retort(left.uid), undefined);
  const next = marchingSheep(s, 5, 1);
  next.actor = 'moderator';
  draw(4.36);
  assert.equal(stagePin(lane, 'heckle'), mouth);
  assert.equal(mouth.visible, true);
  assert.equal(cast.soapbox.retort(next.uid), 'THREAD LOCKED.');
  assert.ok(mouth.x > 50 && mouth.x < 210);
  cast.clear();
  assert.equal(mouth.destroyed, true);
});

void test('an active SPECIAL or a full lane silences the podium until it has room to speak', (t) => {
  const { s, lane, cast, draw } = debate(t);
  const guest = marchingSheep(s, 1, 1);
  guest.actor = 'duty';
  s.meter.special = { id: 'orbital', startTick: 1, caught: [], atHit: 5 };
  draw(0.26);
  assert.equal(lane.getChildByLabel('heckle'), null);
  delete s.meter.special;
  for (let i = 0; i < 6; i += 1) marchingSheep(s, 2 + i / 8, -1);
  draw(0.31);
  assert.equal(lane.getChildByLabel('heckle'), null);
  s.enemies.splice(1);
  draw(0.42);
  assert.equal(cast.soapbox.retort(guest.uid), 'YOU PAID.');
});
