import assert from 'node:assert/strict';
import test from 'node:test';
import { replay, stateHash } from '../../core/src/index.ts';
import { playSim } from '../src/index.ts';
import {
  chaser,
  coinsTaken,
  type WalkAction,
  type WalkState,
  walkSim,
} from './support/walk-sim.ts';

const RING = { seed: 11, width: 24 };

void test('playSim with the chaser on seed 11 stops after the step that takes the third coin, at tick 15', () => {
  const played = playSim(walkSim, {
    options: RING,
    bot: chaser,
    until: coinsTaken(3),
    maxTicks: 5000,
  });
  assert.equal(played.ended, 'until');
  assert.equal(played.log.end, 15);
  assert.deepEqual(played.summary, {
    coins: 3,
    moves: 15,
    at: 9,
    end: 15,
    events: 19,
    coinTicks: [7, 10, 15],
  });
  assert.deepEqual(played.events.at(-1), [
    15,
    { type: 'coin', at: 9, tick: 15 },
  ]);
});

void test('a playSim log replays through @kiln/core replay to the same state, summary and checks', () => {
  const played = playSim(walkSim, {
    options: RING,
    bot: chaser,
    until: coinsTaken(12),
    maxTicks: 5000,
  });
  const run = replay(walkSim, played.log);
  assert.equal(run.mismatch, null);
  assert.equal(stateHash(run.state), stateHash(played.state));
  assert.deepEqual(run.summary, played.summary);
  assert.deepEqual(run.checks, played.log.checks);
});

void test('playSim logs what the bot decides after create at tick 1 and what it decides after step 5 at tick 6', () => {
  const seen: number[] = [];
  const played = playSim<WalkState, WalkAction, never, typeof RING>(
    { ...walkSim, create: (o) => walkSim.create(o, []) },
    {
      options: RING,
      bot: (s, tick) => {
        seen.push(s.tick);
        return tick === 0 || tick === 5 ? ['right', { jump: 2 }] : [];
      },
      maxTicks: 8,
    },
  );
  assert.deepEqual(played.log.inputs, [
    [1, 'right'],
    [1, { jump: 2 }],
    [6, 'right'],
    [6, { jump: 2 }],
  ]);
  assert.deepEqual(seen, [0, 1, 2, 3, 4, 5, 6, 7]);
});

void test('playSim without a stop condition steps exactly maxTicks ticks, ends with maxTicks and checks at 0, 120 and 240', () => {
  const played = playSim(walkSim, {
    options: RING,
    bot: () => [],
    maxTicks: 250,
  });
  assert.equal(played.ended, 'maxTicks');
  assert.equal(played.log.end, 250);
  assert.equal(played.state.tick, 250);
  assert.deepEqual(
    played.log.checks.map(([tick]) => tick),
    [0, 120, 240],
  );
});

void test('playSim hands the stop condition the events of the step it just took', () => {
  const played = playSim(walkSim, {
    options: RING,
    bot: chaser,
    until: (_s, _tick, events) => events.some((ev) => ev.type === 'coin'),
    maxTicks: 5000,
  });
  assert.equal(played.log.end, 7);
  assert.equal(played.state.coins, 1);
});

void test('playSim records the engine field it is given in the log header', () => {
  const played = playSim(walkSim, {
    options: RING,
    bot: () => [],
    maxTicks: 1,
    engine: { node: 'test' },
  });
  assert.deepEqual(played.log.header, {
    format: 1,
    game: 'walk',
    rules: 1,
    hz: 60,
    options: RING,
    engine: { node: 'test' },
  });
});
