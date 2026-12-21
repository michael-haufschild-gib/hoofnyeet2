import { compareText } from './source.mjs';
import { readdirSync } from 'node:fs';
import assert from 'node:assert/strict';
import {
  core,
  furySim,
  data,
  file,
  fixtures,
  specialCost,
  importGameSource,
} from './runtime.mjs';
export { encode, decode } from './transport.mjs';

const { furyRecipes } = await importGameSource(
  'games/fury/scripts/fury-recipes.mjs',
);
/** Use the golden generator’s recipe order, including dependent runs. */
export const registry = furyRecipes(
  file('games/fury/tests/fixtures/fury-checkpoints.json'),
);

/** The generator owns replay names. Missing or extra files never turn into silent coverage changes. */
export function checkNames(files) {
  const names = registry.map((r) => r.name + '.json').sort(compareText);
  assert.equal(
    new Set(names).size,
    names.length,
    'duplicate recording in registry',
  );
  assert.deepEqual(
    [...files].sort(compareText),
    names,
    'gameplay file registry',
  );
}

const isHash = (value) =>
  typeof value === 'string' && /^[0-9a-f]{16}$/.test(value);

const pads = ['L', 'P', 'R', 'S'];
/** The wire action shapes that the portable codec can round-trip. */
export const supportedActions = {
  literals: [...pads, 'X', 'cancel', 'sDown', 'sUp'],
  records: {
    'held,key': { key: pads, held: pads },
    pick: { pick: 'number' },
  },
};

function actionKey(name, action) {
  if (typeof action === 'string') {
    assert.ok(
      supportedActions.literals.includes(action),
      name + ' action ' + action,
    );
    return action;
  }
  assert.ok(
    action && typeof action === 'object' && !Array.isArray(action),
    name + ' action',
  );
  const key = Object.keys(action).sort(compareText).join(',');
  assert.ok(
    Object.hasOwn(supportedActions.records, key),
    name + ' action keys',
  );
  if (key === 'pick') {
    assert.ok(
      Number.isSafeInteger(action.pick) && action.pick >= 0,
      name + ' pick',
    );
    return 'pick';
  }
  assert.ok(
    pads.includes(action.held) && pads.includes(action.key),
    name + ' overlap',
  );
  return 'overlap';
}

function inputStats(name, inputs, end) {
  let last = 0;
  const actions = {};
  let simultaneous = 0;
  for (const [tick, action] of inputs) {
    assert.ok(
      Number.isSafeInteger(tick) && tick >= 1 && tick >= last && tick <= end,
      name + ' tick ' + tick,
    );
    simultaneous += Number(tick === last);
    last = tick;
    const key = actionKey(name, action);
    actions[key] = (actions[key] ?? 0) + 1;
  }
  return { actions, simultaneous };
}

/** Reject unsupported record shapes and out-of-order inputs. */
export function checkHeader(name, log) {
  const { header, inputs, checks, end } = log;
  assert.ok(
    log.summary &&
      !Array.isArray(log.summary) &&
      typeof log.summary === 'object',
    name + ' summary',
  );
  assert.ok(
    Array.isArray(inputs) &&
      inputs.every((t) => Array.isArray(t) && t.length === 2),
    name + ' input tuple',
  );
  assert.ok(
    Array.isArray(checks) &&
      checks.every((t) => Array.isArray(t) && t.length === 3),
    name + ' window tuple',
  );
  assert.equal(header.format, 1, name + ' format');
  assert.equal(header.game, furySim.id, name + ' game');
  assert.equal(header.hz, furySim.hz, name + ' hz');
  assert.equal(header.rules, furySim.rules, name + ' rules');
  assert.ok(Number.isSafeInteger(end) && end >= 0, name + ' end');
  assert.ok(Number.isFinite(header.options.seed), name + ' seed');
  assert.equal(
    checks.length,
    1 + Math.floor(end / core.CHECK_EVERY),
    name + ' window count',
  );
  checks.forEach(([tick, state, events], index) => {
    assert.equal(tick, index * core.CHECK_EVERY, name + ' window ' + index);
    assert.ok(
      isHash(state) && isHash(events),
      name + ' window hashes ' + index,
    );
  });
  const { actions, simultaneous } = inputStats(name, inputs, end);
  const start = checks.at(-1)[0];
  return {
    name,
    seed: header.options.seed,
    stop: header.options.resume?.stop ?? 0,
    end,
    checks: checks.length,
    actions,
    simultaneous,
    tail: end - start,
  };
}

/** Check registry coverage and replay the first verification window. */
export function auditLogs() {
  const names = readdirSync(file(fixtures))
    .filter((name) => name.endsWith('.json') && name !== 'balance.json')
    .sort(compareText);
  assert.ok(names.length > 0, 'missing gameplay logs');
  checkNames(names);
  const logs = names.map((name) => {
    const log = data(fixtures + '/' + name);
    const source = registry.find((r) => r.name + '.json' === name);
    assert.deepEqual(log.bot, source.bot, name + ' recording bot');
    if (typeof source.options !== 'function')
      assert.deepEqual(log.header.options, source.options, name + ' recipe');
    const result = checkHeader(name, log);
    checkOpening(name, log);
    return result;
  });
  const actions = {};
  for (const log of logs)
    for (const [key, n] of Object.entries(log.actions))
      actions[key] = (actions[key] ?? 0) + n;
  const sum = (key) => logs.reduce((n, row) => n + row[key], 0);
  return {
    rules: furySim.rules,
    prices: logs.map(({ name, stop }) => ({ name, cost: specialCost(stop) })),
    hz: furySim.hz,
    checkEvery: core.CHECK_EVERY,
    count: logs.length,
    ticks: sum('end'),
    checks: sum('checks'),
    tails: logs.filter((row) => row.tail > 0).length,
    tailTicks: sum('tail'),
    simultaneous: sum('simultaneous'),
    actions,
    logs,
  };
}

/** Summarize the final partial window separately from stored checks. */
export function endWindow(end, state, events) {
  const tail = end % core.CHECK_EVERY;
  if (tail === 0) return null;
  const last = events.filter(([tick]) => tick > end - tail && tick <= end);
  return [end, core.stateHash(state), core.eventHash(last)];
}

/** Unchanged headers can mask an outcome change. Identify early divergence before issuing a stage. */
export function checkOpening(name, log) {
  const end = Math.min(log.end, core.CHECK_EVERY);
  const first = {
    header: log.header,
    end,
    inputs: log.inputs.filter(([tick]) => tick <= end),
    checks: log.checks.filter(([tick]) => tick <= end),
  };
  const observed = core.replay(furySim, first);
  if (observed.mismatch) {
    const { tick, kind } = observed.mismatch;
    const index = tick / core.CHECK_EVERY;
    throw Error(
      name +
        ' reference drift under declared R' +
        furySim.rules +
        ' at tick ' +
        tick +
        ' (' +
        kind +
        '). Stored ' +
        JSON.stringify(first.checks[index]) +
        ' actual ' +
        JSON.stringify(observed.checks[index]),
    );
  }
}
