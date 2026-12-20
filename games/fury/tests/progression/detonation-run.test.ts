import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import {
  decodeSave,
  encodeSave,
  Runner,
  stateHash,
} from '../../../../packages/core/src/index';
import { ManualClock } from '../../../../packages/testkit/src/index';
import { defaultFurySave, FURY_SAVE } from '../../src/save/save';
import { furySim } from '../../src/sim/def';
import type { Checkpoint } from '../../src/sim/types/types';
import { doubleThumbBot, recordFury } from '../support/fury-bot';

const frozen: { checkpoints: Checkpoint[] } = JSON.parse(
  readFileSync(
    new URL('../fixtures/fury-checkpoints.json', import.meta.url),
    'utf8',
  ),
);

function start() {
  const resume = frozen.checkpoints.find((c) => c.stop === 11);
  if (!resume) throw new Error('missing level 12 fixture');
  return { seed: resume.seed, resume };
}

void test('stamped paired taps at 30, 60 or 120 Hz hit the same two flight cues and same state as direct play', () => {
  const options = start();
  const { inputs, state } = recordFury(
    options,
    doubleThumbBot,
    (s) => s.step === 660,
  );
  for (const fps of [30, 60, 120]) {
    const s = furySim.create(options, []);
    const clock = new ManualClock();
    const run = new Runner(furySim, s, { clock, stall: 'play-on' });
    const flight: [tick: number, stage: string][] = [];
    for (const [at, tap] of inputs)
      run.input(tap, ((at - 0.5) * 1000) / furySim.hz);
    for (let frame = 1; frame <= Math.ceil(5.5 * fps); frame += 1) {
      clock.ms = (frame * 1000) / fps;
      run.frame((tick, events) => {
        for (const ev of events)
          if (ev.type === 'detonation') flight.push([tick, ev.stage]);
      });
    }
    assert.deepEqual(flight, [
      [511, 'launch'],
      [621, 'land'],
    ]);
    assert.equal(s.step, 660);
    assert.equal(stateHash(s), stateHash(state));
  }
});

void test('a loss lets Continue fly on the same fight tick after the count and a win banks that cooldown through reload', () => {
  const died = recordFury(
    start(),
    (s, press) => {
      if (s.step < 660) doubleThumbBot(s, press);
    },
    (s) => s.phase === 'dead',
  ).state;
  assert.equal(died.tally.lastDetonationStop, 11);
  assert.equal(died.checkpoint.tally.lastDetonationStop, undefined);
  assert.equal(died.checkpoint.tries, 1);
  const options = { seed: died.seed, resume: died.checkpoint };
  const again = recordFury(options, doubleThumbBot, (s) => s.step === 871);
  assert.equal(again.state.levelStep, 360);
  assert.equal(again.state.meter.detonationTick, 871);
  const won = recordFury(options, doubleThumbBot, (s) => s.stop === 12);
  assert.equal(won.state.stop, 12);
  const text = encodeSave(FURY_SAVE, {
    ...defaultFurySave(),
    run: won.state.checkpoint,
  });
  const { value } = decodeSave(FURY_SAVE, () => text);
  assert.deepEqual(value.run, won.state.checkpoint);
  assert.equal(value.run?.tally.lastDetonationStop, 11);
});
