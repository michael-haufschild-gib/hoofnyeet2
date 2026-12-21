import { digest } from '../identity.mjs';
import { join } from 'node:path';
import { output, firstDifference } from '../stage.mjs';
import { compareText } from '../source.mjs';
import assert from 'node:assert/strict';
import { writeFileSync, readFileSync } from 'node:fs';
import { decode } from '../transport.mjs';
import { checkHeader, endWindow } from '../flow.mjs';
import { core, furySim } from '../runtime.mjs';
import { diagnoseWindow, traceWindow } from '../diagnostics.mjs';
import { run } from './execute.mjs';
import { literal } from './names.mjs';
const hook = readFileSync(new URL('./trace.luau', import.meta.url), 'utf8');
/** Replay a requested tick range, retaining exact numeric event data. */
export function rows(log, start, end, trace = false) {
  const { inputs, header } = log;
  const source = [
    'local J=require("./js")',
    trace ? hook : '',
    'local replay=require("./replay")',
    'replay(' +
      literal({ header, inputs, end: log.end }) +
      ',' +
      core.CHECK_EVERY +
      ',' +
      (start ?? 'nil') +
      ',' +
      (end ?? 'nil') +
      ')',
    trace ? 'local encode=require("./wire") print(encode(streams))' : '',
  ].join('\n');
  return run(source).map((line) => decode(JSON.parse(line)));
}
function firstValue(a, b, path = '$') {
  if (Object.is(a, b)) return null;
  if (
    !a ||
    !b ||
    typeof a !== 'object' ||
    typeof b !== 'object' ||
    Array.isArray(a) !== Array.isArray(b)
  )
    return {
      path,
      expected: a === undefined ? { absent: true } : a,
      actual: b === undefined ? { absent: true } : b,
    };
  for (const key of new Set([...Object.keys(a), ...Object.keys(b)])) {
    const bad = firstValue(a[key], b[key], path + '.' + key);
    if (bad) return bad;
  }
  return null;
}
/** Recover the earliest differing state, input position and stream context. */
export function details(log, tick, observedLog = log) {
  const start =
    tick === 0
      ? 0
      : Math.floor((tick - 1) / core.CHECK_EVERY) * core.CHECK_EVERY + 1;
  const observed = rows(observedLog, start, tick, true);
  const draws = observed.pop();
  const ref = traceWindow(log, tick);
  const diagnosis = diagnoseWindow(log, tick, observed);
  const idx = (diagnosis?.tick ?? tick) - start;
  const diff = firstValue(ref[idx], observed[idx]);
  const events = {
    expected: ref[idx].events.map((e) => e.type),
    actual: observed[idx].events.map((e) => e.type),
  };
  const streams = draws
    .filter((d) => d.tick <= (diagnosis?.tick ?? tick))
    .slice(-8)
    .map((d) => ({
      ...d,
      expected: core.stream(d.seed, d.label, ...d.keys).s,
    }));
  const at = diagnosis?.tick ?? tick;
  const input = {
    expected: log.inputs.filter(([t]) => t === at),
    actual: observedLog.inputs.filter(([t]) => t === at),
  };
  return { tick, diagnosis, diff, input, events, streams };
}
function diagnose(name, log, tick) {
  const detail = { name, ...details(log, tick) };
  const stamp = { declared: furySim.rules };
  const graphDigest = digest(readFileSync(join(output(stamp), 'receipt.json')));
  writeFileSync(
    firstDifference(furySim.rules),
    JSON.stringify(
      { artifact: 'offline-reference', stamp, graphDigest, ...detail },
      null,
      2,
    ) + '\n',
    { flag: 'wx' },
  );
  throw Error('Mismatch ' + JSON.stringify(detail).slice(0, 750));
}
/** Observe checkpoints at replay boundaries even after the sim's own tick has frozen. */
export function reference(log) {
  const checkpoints = [];
  let tick = 0;
  function observe(state) {
    if (tick % core.CHECK_EVERY === 0 || tick === log.end)
      checkpoints.push([tick, core.stateHash(state.checkpoint)]);
    return state;
  }
  const observer = {
    ...furySim,
    create: (options, out) => observe(furySim.create(options, out)),
    step(state, actions, out) {
      furySim.step(state, actions, out);
      tick++;
      observe(state);
    },
  };
  const baseline = core.replay(observer, structuredClone(log));
  return { ...baseline, checkpoints };
}

/** Compare tick zero, every stored boundary and the final partial window. */
export function compare(name, log, baseline = reference(log)) {
  const report = checkHeader(name, log);
  if (baseline.mismatch) {
    const { tick, kind } = baseline.mismatch;
    const i = tick / core.CHECK_EVERY;
    throw Error(
      name +
        ' JS reference drift in R' +
        furySim.rules +
        ' at tick ' +
        tick +
        ' (' +
        kind +
        '), stored ' +
        JSON.stringify(log.checks[i]) +
        ' actual ' +
        JSON.stringify(baseline.checks[i]),
    );
  }
  assert.deepEqual(baseline.summary, log.summary, name + ' JS summary');
  const expected = log.checks.slice();
  const tail = endWindow(log.end, baseline.state, baseline.events);
  if (tail) expected.push(tail);
  const ordered = rows(log),
    last = ordered.pop();
  assert.equal(ordered.length, expected.length, name + ' window count');
  assert.deepEqual(last.inputs, log.inputs, name + ' action order');
  let next = 0;
  const eventTypes = new Set();
  const windows = [];
  assert.equal(
    baseline.checkpoints.length,
    expected.length,
    name + ' checkpoint count',
  );
  for (const [i, [tick, s, e]] of expected.entries()) {
    const entry = ordered[i];
    for (const [, event] of entry.events) eventTypes.add(event.type);
    assert.equal(entry.tick, tick, name + ' check tick');
    while (log.inputs[next]?.[0] <= tick) next++;
    assert.equal(entry.index, next, name + ' applied action count');
    const state = core.stateHash(entry.state);
    const events = core.eventHash(entry.events);
    if (state !== s || events !== e) diagnose(name, log, tick);
    const checkpoint = core.stateHash(entry.state.checkpoint);
    assert.deepEqual(
      [tick, checkpoint],
      baseline.checkpoints[i],
      name + ' checkpoint at ' + tick,
    );
    windows.push([tick, state, events, checkpoint, next, entry.events.length]);
  }
  assert.deepEqual(last.summary, baseline.summary, name + ' Luau summary');
  return {
    name,
    checks: report.checks,
    end: log.end,
    extra: tail,
    windows,
    inputs: log.inputs.length,
    inputHash: core.stateHash(last.inputs),
    actionCounts: report.actions,
    eventsApplied: baseline.events.length,
    simultaneous: report.simultaneous,
    summary: last.summary,
    eventTypes: [...eventTypes].sort(compareText),
  };
}
