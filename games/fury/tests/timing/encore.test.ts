import assert from 'node:assert/strict';
import test from 'node:test';
import { wound } from '../../src/sim/combat/blast';
import { bossAct } from '../../src/sim/content/bosses';
import type { Cause } from '../../src/sim/types/types';
import { bossBout } from '../combat/late-cast';
import { stepOnce } from '../support/fury-bot';

function loss(
  stop: number,
  extraAct: number,
  cause: Cause,
  damage = 1,
  tries = 0,
) {
  const { s, host } = bossBout(stop);
  s.checkpoint.tries = tries;
  s.pony.invuln = 80;
  const target = 1 + bossAct(host.actor).moves.length + extraAct;
  for (let i = 0; i < 7200 && host.count < target; i++) stepOnce(s);
  assert.equal(host.count, target);
  const before = host.hp;
  wound(s, host, damage, cause, 'perfect');
  return before - host.hp;
}

void test('levels four through twelve double kicks and returns only on the first visit once the boss starts repeating its whole act', () => {
  assert.equal(loss(3, 0, 'kick'), 1);
  assert.equal(loss(2, 1, 'kick'), 1);
  assert.equal(loss(3, 1, 'kick'), 2);
  assert.equal(loss(4, 1, 'rampage', 2), 4);
  assert.equal(loss(11, 1, 'return'), 2);
  assert.equal(loss(12, 1, 'kick'), 1);
  for (const cause of [
    'super',
    'perk',
    'special',
    'blast',
    'gadget',
    'drive',
    'trick',
  ] as const)
    assert.equal(loss(3, 1, cause), 1, cause);
});

void test('a rematch after the countdown opens the double kick on the last move and never rewards a passive helper', () => {
  assert.equal(loss(5, 0, 'kick'), 1);
  assert.equal(loss(5, -1, 'kick', 1, 1), 1);
  assert.equal(loss(5, 0, 'kick', 1, 1), 2);
  assert.equal(loss(5, 0, 'return', 1, 2), 2);
  assert.equal(loss(5, 0, 'gadget', 1, 1), 1);
  assert.equal(loss(2, 0, 'kick', 1, 1), 1);
  assert.equal(loss(12, 0, 'kick', 1, 1), 1);
});
