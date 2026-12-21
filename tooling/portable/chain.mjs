import assert from 'node:assert/strict';
import { data, fixtures } from './runtime.mjs';
import { reference, compare, rows } from './parity/replay.mjs';
import { diagnoseWindow } from './diagnostics.mjs';

// Recorded level 49 through the first SP and S, then two extra four-button phrases.
// Only inputs change. The original header, checkpoint, creatures and score remain the game's.
function followup(tick, side) {
  return [
    [tick, side],
    [tick + 18, side],
    [tick + 35, 'P'],
    [tick + 49, 'sDown'],
    [tick + 51, 'sUp'],
  ];
}

/** This diagnostic is separate from the fixed recording corpus and is never written as a fixture. */
export function chainTrace() {
  const source = data(fixtures + '/boot-stop48.json');
  const inputs = [
    ...source.inputs.filter(([t]) => t <= 274),
    ...followup(316, 'R'),
    ...followup(370, 'L'),
  ];
  const candidate = { header: source.header, inputs, end: 600, checks: [] };
  const ref = reference(candidate);
  const log = { ...candidate, checks: ref.checks, summary: ref.summary };
  const launches = [],
    awards = [],
    hits = [];
  for (const [tick, event] of ref.events) {
    if (event.type === 'special' && event.stage === 'fire' && event.footwork)
      launches.push([tick, event.footwork.code]);
    if (event.type === 'footwork') awards.push([tick, event.code]);
    if (event.type === 'hit' && event.footwork)
      hits.push([tick, event.footwork.code, event.uid]);
  }
  assert.equal(launches.length, 3);
  assert.ok(launches.at(-1)[0] < hits[0][0]);
  assert.deepEqual(
    new Set(hits.map(([, code]) => code)),
    new Set(launches.map(([, code]) => code)),
  );
  assert.deepEqual(
    awards.map(([, code]) => code),
    ref.state.tally.recent,
  );
  return { log, launches, awards, hits };
}

/** Check the real concurrent strike order and isolate an event-only negative control. */
export function chainCheck() {
  const { log, launches, awards, hits } = chainTrace();
  const comparison = compare('supplemental-chain-stop48', log);
  const live = rows(log, 481, 600);
  assert.equal(diagnoseWindow(log, 600, live), null);
  live.find((row) => row.tick === 590).events.reverse();
  const negative = diagnoseWindow(log, 600, live);
  assert.equal(negative.kind, 'events');
  assert.equal(negative.tick, 590);
  return {
    comparison,
    launches,
    awards,
    hits,
    deliberateEventReorder: negative,
  };
}
