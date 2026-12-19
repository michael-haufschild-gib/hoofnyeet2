import assert from 'node:assert/strict';
import test from 'node:test';
import { wound } from '../../src/sim/combat/blast';
import { hasAct } from '../../src/sim/content/bosses';
import { STEP } from '../../src/sim/tuning';
import { HeadlinerPerformance } from '../../src/view/headliners/performance';
import { bossBout, bossLaunch } from '../combat/late-cast';
import { stepOnce } from '../support/fury-bot';

void test('a blast without a hoof signal earns one full recoil from each headliner and settles back into its wounded idle', () => {
  for (let stop = 0; stop < 36; stop++) {
    const { s, host } = bossBout(stop);
    if (!hasAct(host.actor)) assert.fail(host.actor);
    bossLaunch(s, host);
    const watching = new HeadlinerPerformance(host.actor);
    const late = new HeadlinerPerformance(host.actor);
    watching.update(s, host, s.time);
    stepOnce(s);
    assert.equal(wound(s, host, 2, 'blast', 'good'), false);
    assert.equal(host.hp, host.maxHp - 2);
    watching.update(s, host, s.time);
    for (const elapsed of [0.13, 0.45]) {
      const time = s.time + elapsed;
      watching.update(s, host, time);
      late.update(s, host, time);
      if (elapsed < 0.2)
        assert.notDeepEqual(watching.pose.local, late.pose.local, host.actor);
      else assert.deepEqual(watching.pose.local, late.pose.local, host.actor);
    }
  }
});

void test('a held hoof arriving before a slow frame keeps its authored pose and does not react twice to the same point of damage', () => {
  const { s, host } = bossBout(1);
  bossLaunch(s, host);
  const act = new HeadlinerPerformance('jaws');
  const expected = new HeadlinerPerformance('jaws');
  act.update(s, host, s.time);
  stepOnce(s);
  act.hit(s.time, 'hoof');
  expected.hit(s.time, 'hoof');
  wound(s, host, 1, 'kick', 'perfect');
  for (let i = 0; i < 17; i++) stepOnce(s);
  act.update(s, host, s.time + STEP);
  expected.update(s, host, s.time + STEP);
  assert.deepEqual(act.pose.local, expected.pose.local);
});
