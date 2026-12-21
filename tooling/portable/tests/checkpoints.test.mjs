import test from 'node:test';
import assert from 'node:assert/strict';
import { reference } from '../parity/replay.mjs';
import { core, data, fixtures, furySim } from '../runtime.mjs';

void test('unmodified JS takes the same windows, summaries and checkpoint fingerprints with a non-aligned tail', () => {
  const input = data(fixtures + '/tutorial-11.json');
  const original = structuredClone(input);
  const ref = reference(input);
  const ordinary = core.replay(furySim, original);
  assert.deepEqual(input, original);
  assert.deepEqual(ref.checks, ordinary.checks);
  assert.deepEqual(ref.summary, input.summary);
  assert.equal(ref.checkpoints.length, input.checks.length + 1);
  assert.deepEqual(ref.checkpoints[0], [
    0,
    core.stateHash(furySim.create(input.header.options, []).checkpoint),
  ]);
  assert.deepEqual(ref.checkpoints.at(-1), [
    input.end,
    core.stateHash(ordinary.state.checkpoint),
  ]);
});

void test('aligned or zero length means precisely one row per stored boundary even on a frozen sim', () => {
  const input = data(fixtures + '/death-stop08.json');
  const length =
    Math.ceil(input.end / core.CHECK_EVERY) * core.CHECK_EVERY +
    core.CHECK_EVERY;
  const ref = reference({ ...input, end: length });
  assert.equal(ref.state.phase, 'dead');
  assert.deepEqual(ref.checkpoints.at(-1), [
    length,
    core.stateHash(ref.state.checkpoint),
  ]);
  assert.equal(ref.checkpoints.length, length / core.CHECK_EVERY + 1);
  assert.deepEqual(
    reference({
      ...input,
      end: 0,
      inputs: [],
      checks: input.checks.slice(0, 1),
    }).checkpoints,
    [ref.checkpoints[0]],
  );
});
