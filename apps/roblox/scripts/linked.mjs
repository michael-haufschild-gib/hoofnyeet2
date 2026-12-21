import { writeSummary } from '../../../tooling/portable/source.mjs';
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync, unlinkSync } from 'node:fs';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import {
  prepare,
  app,
  generated,
  home,
  tree,
  json,
  digest,
  pretty,
} from './sources.mjs';
import { verified } from './link.mjs';
import { probes } from './probes/probes.mjs';
import { core, data, fixtures } from '../../../tooling/portable/runtime.mjs';
import { decode } from '../../../tooling/portable/transport.mjs';
import { release } from '../../../tooling/portable/parity/execute.mjs';
import { reference } from '../../../tooling/portable/parity/replay.mjs';
import { literal } from '../../../tooling/portable/parity/names.mjs';
import { overtimeLogs } from '../../../tooling/portable/overtime.mjs';
import { checkNames, endWindow } from '../../../tooling/portable/flow.mjs';

const { report } = tree();
const { receipt } = prepare();
const work = join(home, 'work');
const stage = json(join(work, 'stage.json'));
const record = json(join(work, stage.relative, 'receipt.json'));
assert.equal(record.graph, report.graphDigest);
assert.equal(digest(pretty(receipt)), record.projection);
const env = { LANG: 'C', TMPDIR: work };
const bin = process.env.FURY_LUAU;
verified(bin, release.executable_sha256);
const fn = join(work, 'linked-case.luau');
function helper(name, suffix = '') {
  const source = readFileSync(
    join(generated, 'test-only', name + '.luau'),
    'utf8',
  );
  assert.ok(!source.includes(']=====]'));
  return (
    'local ' +
    name +
    '=helper([=====[' +
    source +
    ']=====],"' +
    name +
    '"' +
    suffix +
    ')'
  );
}
const base = [
  readFileSync(join(app, 'scripts/linked.luau'), 'utf8'),
  helper('wire'),
  helper('replay', ',wire'),
].join('\n');
function run(log) {
  const { header, inputs, end } = log;
  const script =
    base +
    '\nreplay(' +
    literal({ header, inputs, end }) +
    ',' +
    core.CHECK_EVERY +
    ')\n';
  writeFileSync(fn, script, { flag: 'wx' });
  try {
    const result = spawnSync(bin, [fn], {
      cwd: work,
      env,
      timeout: 120_000,
      maxBuffer: 96 * 1024 * 1024,
    });
    if (result.error) throw result.error;
    assert.equal(
      result.status,
      0,
      result.stderr.toString('utf8').slice(0, 800),
    );
    assert.equal(result.stderr.length, 0);
    const stdout = result.stdout.toString('utf8');
    assert.ok(stdout.endsWith('\n'));
    return stdout
      .trimEnd()
      .split('\n')
      .map((x) => decode(JSON.parse(x)));
  } finally {
    unlinkSync(fn);
  }
}
function compare(name, log, rows, expected) {
  const tail = rows.at(-1);
  assert.deepEqual(tail.inputs, log.inputs, name + ' input order');
  assert.deepEqual(tail.summary, log.summary, name + ' terminal summary');
  assert.equal(rows.length, expected.length + 1, name + ' window count');
  let current = 0;
  const checks = [];
  for (const [i, check] of expected.entries()) {
    const row = rows[i];
    while (log.inputs[current]?.[0] <= row.tick) current++;
    const label = name + ' tick ' + check[0];
    assert.equal(row.index, current, label + ' input cursor');
    const actual = [
      row.tick,
      core.stateHash(row.state),
      core.eventHash(row.events),
      core.stateHash(row.state.checkpoint),
      row.index,
      row.events.length,
    ];
    assert.deepEqual(actual, check, label + ' state / events / checkpoint');
    checks.push(actual);
  }
  return {
    name,
    ticks: log.end,
    windows: checks.length,
    inputs: log.inputs.length,
    events: checks.reduce((s, r) => s + r[5], 0),
    inputHash: core.stateHash(tail.inputs),
    windowsDigest: digest(JSON.stringify(checks)),
    summaryHash: core.stateHash(tail.summary),
  };
}
function liveReference(log) {
  const js = reference(log);
  assert.equal(js.mismatch, null, 'JS replay drift');
  assert.deepEqual(js.checks, log.checks);
  assert.deepEqual(js.summary, log.summary);
  const tail = endWindow(log.end, js.state, js.events);
  const checkpoints = log.checks.slice();
  if (tail) checkpoints.push(tail);
  let e = 0,
    input = 0;
  return checkpoints.map(([t, s, h], i) => {
    const from = e;
    while (js.events[e]?.[0] <= t) e++;
    while (log.inputs[input]?.[0] <= t) input++;
    assert.equal(js.checkpoints[i][0], t);
    return [t, s, h, js.checkpoints[i][1], input, e - from];
  });
}
const { chain, paid } = probes();
const chainChecks = liveReference(chain);
assert.deepEqual(chainChecks, report.supplementalChain.comparison.windows);
const rehearsal = run(chain);
const sample = compare('triple', chain, rehearsal, chainChecks);
const swapped = structuredClone(rehearsal);
swapped.at(-2).events.reverse();
assert.throws(
  () => compare('event-order', chain, swapped, chainChecks),
  /tick 600/,
);
const mismatched = structuredClone(rehearsal);
mismatched.at(-1).inputs.reverse();
assert.throws(
  () => compare('input-order', chain, mismatched, chainChecks),
  /input order/,
);
const damaged = structuredClone(rehearsal);
damaged[1].state.checkpoint.stop++;
assert.throws(
  () => compare('checkpoint', chain, damaged, chainChecks),
  /tick 120/,
);
assert.throws(
  () =>
    run({
      ...chain,
      header: { ...chain.header, rules: chain.header.rules + 1 },
    }),
  /stale rules/,
);
const checks = [sample, compare('paid', paid, run(paid), liveReference(paid))];
assert.throws(
  () =>
    run({
      ...chain,
      header: { ...chain.header, rules: chain.header.rules - 1 },
    }),
  /stale rules/,
);
const overtime = overtimeLogs().map(({ level, attempt, hearts, log }, i) => {
  const trial = report.overtime.trials[i];
  assert.deepEqual(
    [level, attempt, hearts, log.end],
    [trial.level, trial.attempt, trial.hearts, trial.ticks],
  );
  assert.deepEqual(liveReference(log), trial.windows);
  const rows = run(log);
  const first = rows[0].state;
  assert.equal(first.pony.hearts, hearts);
  assert.equal(first.pony.maxHearts, hearts);
  assert.equal(first.checkpoint.tries, attempt - 1);
  assert.equal(rows.at(-2).state.checkpoint.tries, attempt);
  return {
    ...compare('retry-' + level + '-' + attempt, log, rows, trial.windows),
    level,
    attempt,
    hearts,
  };
});
assert.equal(overtime.length, 20);
const records = [];
for (const row of report.reports) {
  const log = data(fixtures + '/' + row.name);
  assert.deepEqual(
    liveReference(log),
    row.windows,
    row.name + ' independent replay',
  );
  const result = compare(row.name, log, run(log), row.windows);
  assert.equal(result.inputHash, row.inputHash);
  records.push(result);
  writeSummary(
    'Linked',
    row.name,
    result.ticks,
    result.windows,
    result.inputs,
    result.events,
  );
}
const totals = {};
for (const k of ['ticks', 'windows', 'inputs', 'events']) {
  totals[k] = records.reduce((sum, row) => sum + row[k], 0);
  assert.equal(totals[k], report.totals[k]);
}
checkNames(records.map((row) => row.name));
const output = {
  runner: 'Luau CLI ' + release.tag + '; emulated ModuleScript resolver',
  graph: report.graphDigest,
  projection: record.projection,
  sourceGraph: record.sourceGraph,
  cases: records.length,
  totals,
  records,
  checks,
  overtime,
  negative: [
    'event-order@600',
    'input-order',
    'checkpoint@120',
    'future-rules',
    'prior-rules',
  ],
};
writeFileSync(join(work, 'linked.json'), pretty(output));
writeSummary(
  'Linked CLI replay',
  totals,
  'plus 20 retries, two overlap variants, five negative controls',
);
