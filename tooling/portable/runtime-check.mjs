import { overtimeCheck } from './overtime.mjs';
import { chainCheck } from './chain.mjs';
import { compareText, writeSummary } from './source.mjs';
import { eventCoverage } from './exercises.mjs';
import assert from 'node:assert/strict';
import { registry } from './flow.mjs';
import { core, data, fixtures, furySim } from './runtime.mjs';
import { compare, details, rows, reference } from './parity/replay.mjs';
import { verifyContent } from './parity/content.mjs';
import { checkVectors } from './vectors.mjs';
import { verifyVectors } from './parity/vectors.mjs';
import { diagnoseWindow } from './diagnostics.mjs';
import { installDriver, release } from './parity/execute.mjs';

/** Replay in generator order so Again must use the preceding death's actual checkpoint. */
function strictCorpus(graph) {
  const reports = [];
  const completed = new Map();
  for (const recipe of registry) {
    const name = recipe.name + '.json';
    const input = data(fixtures + '/' + name);
    const options =
      typeof recipe.options === 'function'
        ? recipe.options(completed)
        : recipe.options;
    assert.deepEqual(input.header.options, options, name + ' registry options');
    const baseline = reference(input);
    const result = compare(name, input, baseline);
    result.events = eventCoverage(baseline.events);
    completed.set(recipe.name, { state: baseline.state });
    reports.push(result);
    writeSummary(
      'MATCH',
      name,
      result.end,
      result.checks,
      result.extra ? 'plus tail' : 'exact',
    );
  }
  assert.equal(reports.length, graph.audit.count);
  const eventTypes = new Set(reports.flatMap((row) => row.eventTypes));
  assert.deepEqual(
    [...eventTypes].sort(compareText),
    graph.events,
    'frozen Luau recordings must exercise every FuryEvent type',
  );
  assert.equal(
    reports.reduce((n, r) => n + r.end, 0),
    graph.audit.ticks,
  );
  return reports;
}

function shortClip(log, inputs) {
  return {
    ...log,
    inputs,
    end: 522,
    checks: log.checks.filter(([tick]) => tick <= 522),
  };
}

/** A cancellation absent from the registry and a negative control for first-tick diagnostics. */
function diagnosticControls() {
  const tutorial = data(fixtures + '/tutorial-11.json');
  const chord = shortClip(tutorial, [
    [515, 'sDown'],
    [516, 'cancel'],
    [517, 'sUp'],
    [518, 'P'],
    [518, { key: 'S', held: 'P' }],
    [519, 'L'],
    [519, { key: 'R', held: 'L' }],
  ]);
  const actual = rows(chord, 481, 522);
  assert.equal(diagnoseWindow(chord, 522, actual), null);
  assert.deepEqual(rows(chord).at(-1).inputs, chord.inputs);
  const ref = shortClip(tutorial, [[515, 'L']]);
  const changed = shortClip(tutorial, [[515, 'R']]);
  const detail = details(ref, 522, changed);
  assert.equal(detail.diagnosis.tick, 515);
  assert.equal(detail.diagnosis.inputIndex, 0);
  assert.equal(detail.diagnosis.seed, tutorial.header.options.seed);
  assert.equal(detail.diagnosis.rules, furySim.rules);
  assert.match(detail.diagnosis.path, /^\$\./);
  const stream = detail.streams.at(-1);
  assert.equal(
    stream.state,
    core.stream(stream.seed, stream.label, ...stream.keys).s,
  );
  const boot = data(fixtures + '/boot-stop48.json');
  const stripped = structuredClone(boot);
  const at = stripped.inputs.findIndex(([, a]) => a.held === 'S');
  assert.ok(at >= 0, 'boot clip must exercise a real SP hold');
  const [tick, action] = stripped.inputs[at];
  stripped.inputs[at] = [tick, action.key];
  const end = Math.ceil(tick / core.CHECK_EVERY) * core.CHECK_EVERY;
  const held = details(boot, end, stripped);
  assert.equal(held.diagnosis.tick, tick);
  assert.equal(held.diagnosis.inputIndex, at);
  assert.match(held.diagnosis.path, /\.held$/);
  return {
    cancellation: chord.inputs.length,
    deliberateMismatch: detail,
    removedHold: held,
  };
}

/** Compare the approved corpus and arithmetic probes without updating fixtures. */
export async function runtimeCheck(graph) {
  const { stamp } = graph.receipt;
  installDriver(graph);
  const content = await verifyContent(graph);
  assert.deepEqual(content, graph.data);
  const referenceVectors = await checkVectors();
  const vectors = await verifyVectors();
  assert.equal(referenceVectors.draws, vectors.draws);
  assert.equal(referenceVectors.mathCases, vectors.mathCases);
  assert.equal(
    stamp.preview,
    undefined,
    'unapproved runs cannot establish parity',
  );
  const diagnostics = diagnosticControls();
  const reports = strictCorpus(graph);
  const chain = chainCheck();
  const totals = {
    game: furySim.id,
    rules: furySim.rules,
    hz: furySim.hz,
    luau: release.tag,
    modules: graph.modules.length,
    types: graph.types.length,
    staticExports: content.length,
    cases: reports.length,
    recordedEventTypes: new Set(reports.flatMap((row) => row.eventTypes)).size,
    all: !!graph.audit && reports.length === graph.audit.count,
    ticks: reports.reduce((n, r) => n + r.end, 0),
    stored: reports.reduce((n, r) => n + r.checks, 0),
    tails: reports.filter((r) => r.extra).length,
    windows: reports.reduce((n, r) => n + r.windows.length, 0),
    events: reports.reduce((n, r) => n + r.eventsApplied, 0),
    inputs: reports.reduce((n, r) => n + r.inputs, 0),
    actions: graph.audit.actions,
    simultaneous: graph.audit.simultaneous,
  };
  return {
    artifact: 'offline-reference',
    stamp,
    compiler: graph.receipt.compiler,
    checkEvery: graph.receipt.checkEvery,
    sources: [...graph.receipt.inputs, ...graph.types, ...graph.modules]
      .filter((v, i, a) => a.findIndex((w) => v.source === w.source) === i)
      .map(({ source, digest }) => ({ source, digest })),
    toolDigests: graph.receipt.tools,
    graphDigest: graph.graphDigest,
    totals,
    release,
    referenceVectors,
    vectors,
    content,
    reports,
    windowFields: [
      'tick',
      'stateHash',
      'eventHash',
      'checkpointHash',
      'actionsApplied',
      'eventsInWindow',
    ],
    diagnostics,
    supplementalChain: chain,
    overtime: overtimeCheck(),
  };
}
