import assert from 'node:assert/strict';
import { core, furySim, statePath } from './runtime.mjs';
import { checkHeader, encode, decode } from './flow.mjs';

const copy = (value) => decode(encode(value));

function firstTick(log, end) {
  assert.ok(
    Number.isSafeInteger(end) &&
      end >= 0 &&
      end <= log.end &&
      (end === log.end || end % core.CHECK_EVERY === 0),
    'window boundary',
  );
  const from =
    end === 0
      ? 0
      : Math.floor((end - 1) / core.CHECK_EVERY) * core.CHECK_EVERY + 1;
  return from;
}

/** Re-run through the first bad window. No seek by frozen sim time. */
export function traceWindow(log, end) {
  checkHeader('diagnostic', log);
  const from = firstTick(log, end);
  const out = [];
  const state = furySim.create(copy(log.header.options), out);
  const observed = [];
  let next = 0;
  for (let tick = 0; tick <= end; tick++) {
    const inputIndex = next;
    if (tick > 0) {
      const actions = [];
      while (log.inputs[next]?.[0] === tick)
        actions.push(log.inputs[next++][1]);
      out.length = 0;
      furySim.step(state, actions, out);
    }
    if (tick >= from)
      observed.push({
        tick,
        inputIndex,
        state: copy(state),
        events: copy(out),
      });
  }
  return observed;
}

/** Rows here are already decoded by the caller. Transient differences can disappear at later ticks. */
export function diagnoseWindow(log, end, rows) {
  const expected = traceWindow(log, end);
  assert.equal(rows.length, expected.length, 'missing or extra tick');
  for (let i = 0; i < expected.length; i++) {
    const ref = expected[i],
      got = rows[i];
    assert.equal(got.tick, ref.tick, 'invalid tick sequence');
    const details = {
      rules: log.header.rules,
      seed: log.header.options.seed,
      tick: ref.tick,
      inputIndex: ref.inputIndex,
    };
    if (core.stateHash(ref.state) !== core.stateHash(got.state)) {
      return {
        ...details,
        kind: 'state',
        path: statePath(ref.state, got.state),
      };
    }
    if (core.eventHash(ref.events) !== core.eventHash(got.events)) {
      return {
        ...details,
        kind: 'events',
        path: statePath(ref.events, got.events),
        expected: ref.events.map((e) => e.type),
        actual: got.events.map((e) => e.type),
      };
    }
  }
  return null;
}
