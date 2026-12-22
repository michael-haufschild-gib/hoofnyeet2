import assert from 'node:assert/strict';
import test from 'node:test';
import { kickable } from '../../src/sim/combat/kick';
import { tapFury } from '../../src/sim/sim';
import { castBout } from './tickets';
import { stepOnce } from '../support/fury-bot';
import { shaderCanvas } from '../support/shader-canvas';

function stage(
  level: number,
  t: Parameters<typeof shaderCanvas>[0],
  seed = 11,
) {
  const { s, host, tickets, draw } = castBout(t, level, seed);
  const left = tickets[0];
  const right = tickets[1];
  if (!left || !right) assert.fail('No double bill');
  function wait(until: () => boolean) {
    for (let ticks = 0; ticks < 600 && !until(); ticks++) {
      stepOnce(s);
      if (s.step % 10 === 0) draw();
    }
    assert.ok(until(), level + ' stuck at ' + s.step);
    draw();
  }
  return { host, s, left, right, draw, wait };
}

void test('the clock takes the cart wheel on the return and the first clean blow sends the real bird across the arena', (t) => {
  shaderCanvas(t);
  for (const level of [13, 37]) {
    const { s, host, left, right, wait } = stage(level, t);
    const clock = right.e;
    const thief = level === 37;
    const first = thief ? right : left;
    const other = thief ? left : right;
    assert.equal(clock.actor, 'cuckoo');
    wait(() => kickable(s, first.e, first.e.side));
    assert.equal(first.part('stolen wheel').visible, true);
    assert.equal(other.part('stolen wheel').visible, false);
    assert.equal(kickable(s, other.e, other.e.side), false);
    const tyre = first.part('stolen wheel');
    assert.ok(Math.abs(tyre.x - first.e.side * 53 - first.actor.contact.x) < 1);
    const body = right.part('wing');
    const home = body.getGlobalPosition().x;
    tapFury(s, first.e.side);
    stepOnce(s);
    if (!thief) {
      assert.equal(host.bout?.move, 'roll');
      assert.equal(host.shove?.span, 0.12);
      continue;
    }
    assert.equal(host.bout?.move, 'spill');
    assert.equal(clock.bout?.move, 'spill');
    const hit = s.step;
    wait(() => s.step >= hit + 48);
    const away = body.getGlobalPosition().x;
    assert.ok((home - away) * clock.side > 145);
    assert.equal(s.tally.hurts, 0);
    assert.equal(host.hp, host.maxHp);
  }
});

void test('Cod adds a second working handle on the return, each counter throws the actual chef above one shared skillet', (t) => {
  shaderCanvas(t);
  for (const level of [32, 200]) {
    const { s, host, left, right, wait, draw } = stage(level, t);
    const pair = level === 200;
    assert.equal(host.actor, 'chef');
    assert.equal(right.e.actor, 'codfish');
    wait(
      () =>
        kickable(s, host, host.side) &&
        (!pair || kickable(s, right.e, right.e.side)),
    );
    const iron = left.part('cast iron');
    assert.equal(iron.visible, true);
    assert.equal(left.part('egg table').visible, false);
    assert.equal(right.e.bout?.kind, pair ? 'pan' : 'second');
    if (pair) {
      assert.equal(right.part('hot handle').visible, true);
      assert.equal(right.part('cast iron').visible, false);
      for (const span of [290, 620, 290]) {
        draw(span);
        assert.ok(
          Math.abs(iron.getGlobalPosition().x) < 2,
          'skillet slipped at ' + span,
        );
      }
    }
    const chef = left.part('spoon').parent;
    if (!chef) assert.fail('spoon detached from chef');
    const first = pair ? right : left;
    const grip = first.part('hot handle');
    assert.equal(first.actor.contact.x, first.e.side * grip.x * -1);
    assert.equal(first.actor.contact.y, grip.y);
    tapFury(s, first.e.side);
    stepOnce(s);
    if (pair) {
      draw();
      assert.equal(host.hp, host.maxHp);
      tapFury(s, host.side);
      stepOnce(s);
    }
    const hit = s.step;
    wait(() => s.step >= hit + 37);
    assert.ok(Math.abs(chef.rotation) > 2 && chef.y < -161);
    assert.equal(s.tally.hurts, 0);
    left.actor.finalHit(s.time);
    left.actor.finish(s.time + 0.18);
    assert.equal(left.part('egg table').visible, true);
    assert.ok(chef.scale.y < 0.61);
    if (pair) {
      right.actor.finalHit(s.time);
      right.actor.finish(s.time + 0.18);
      assert.equal(right.part('egg table').visible, false);
    }
  }
});
