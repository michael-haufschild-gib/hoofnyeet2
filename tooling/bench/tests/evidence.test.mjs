import assert from 'node:assert/strict';
import test from 'node:test';
import { decodeSave } from '../../../packages/core/src/index.ts';
import { FURY_SAVE } from '../../../games/fury/src/save/save.ts';
import { optionsFor, planRun } from '../../../games/fury/src/ui/selection.ts';
import { collector } from './probe.mjs';
import { launchSample } from '../fury/metrics.mjs';
import { checkProfileReference, profileScenario } from '../fury/scenario.mjs';

const LIVE = profileScenario('live');
const RETRY = profileScenario('death-stop08');
const FREE = profileScenario('daily-2026-12-16');

function row(stamp, tick) {
  return [stamp, stamp + 1, 1, 0, 2, 0, 1, stamp + 5, tick, 0, 1, 0];
}

function recording(scenario) {
  const { opening, restart, options, replay, impact, end } = scenario;
  return {
    actions: (replay?.inputs ?? []).map(([tick, key]) => [
      tick,
      key,
      (tick * 1000) / 120,
      0,
    ]),
    physical: [],
    events: [[impact, 'hit', null, 4500]],
    poses: [[12, 203, 1, 11 / 120, true]],
    levels: structuredClone([
      { at: 12, ...opening },
      ...(restart ? [{ at: 20005, ...restart }] : []),
    ]),
    selection: structuredClone({
      ...options,
      free: Boolean(scenario.freeLevel),
    }),
    marks: {
      title: 10,
      start: 11,
      play: 12,
      mediaSet1: 13,
      mediaSet2: 14,
      mediaSet3: 16,
      mediaSet4: 17,
      mediaSet5: 18,
      kit: 22,
      control0Draw: 23,
      control0Presented: 38,
      hit: 4500,
      hitPresented: 4521,
      end: 20000,
    },
    last: end,
    lost: 0,
    failures: [],
    visibility: 'visible',
    rendered: 3,
    rows: [
      row(24, 0),
      row(202, 12),
      row(4502, 522),
      row(4520, 523),
      row(15072, 1804),
    ],
    starts: [],
    due: [],
    faults: [],
    heard: [],
    pressures: [],
    resources: [],
  };
}

function liveTrace() {
  const data = recording(LIVE);
  data.selection.seed = 167890;
  data.selection.tutorial = true;
  data.selection.resume = null;
  data.selection.feats = [];
  data.actions = [
    [11, 'L', 199, 0],
    [521, 'L', 4499, 0],
    [1498, 'cancel', 16015, 0],
  ];
  data.physical = [
    [11, 'L', 190, 198, false, 0],
    [521, 'L', 4490, 4497, false, 0],
  ];
  data.due = [
    [10, 'L', 11, 199, 0, 190],
    [520, 'L', 521, 4499, 0, 4490],
  ];
  data.poses.push([522, 4503, 1, 521 / 120, true]);
  data.events[0][0] = 521;
  data.beforeResume = 1497;
  data.marks.resume = 16000;
  data.marks.resumePresented = 16025;
  return data;
}

function errors(data, scenario = LIVE) {
  return launchSample(data, scenario, 60, scenario.end).errors;
}

void test('live proof matches two eligible left kicks and their separate presentations on a new seed', () => {
  const data = liveTrace();
  assert.deepEqual(errors(data), []);
  const report = launchSample(data, LIVE, 60, LIVE.end);
  assert.deepEqual(report.input.live.eligible, [11, 521]);
  assert.equal(report.input.live.nextFrameMs.n, 2);
});

void test('live Pause logs its own first resumed tick without counting it as a third tap', () => {
  const data = liveTrace();
  const report = launchSample(data, LIVE, 60, LIVE.end);
  assert.deepEqual(
    [
      report.input.expected,
      report.input.applied,
      report.input.resumeCancelTick,
    ],
    [2, 2, 1498],
  );
  assert.deepEqual(report.errors, []);
  data.actions[2][0]++;
  assert.ok(errors(data).includes('Missing or misplaced live input reset'));
  data.actions[2][0]--;
  data.actions[2][2] = 15998;
  assert.ok(errors(data).includes('Missing or misplaced live input reset'));
  data.actions.pop();
  assert.ok(errors(data).includes('Missing or misplaced live input reset'));
});

void test('live Pause rejects duplicate resets and stray commands after the two physical taps', () => {
  const data = liveTrace();
  data.actions.push([1499, 'cancel', 16018, 0]);
  assert.ok(errors(data).includes('Wrong number of applied presses'));
  data.actions.splice(2, 1);
  data.actions[2] = [1498, 'sDown', 16015, 0];
  assert.ok(errors(data).includes('Missing or misplaced live input reset'));
  assert.ok(errors(data).includes('Wrong number of applied presses'));
});

void test('live launch refuses an invisible second pose and a reused first kick', () => {
  const data = liveTrace();
  data.poses.pop();
  assert.ok(errors(data).includes('Missing live kick response'));
  data.poses.push([522, 4503, 1, 11 / 120, true]);
  assert.ok(errors(data).includes('Missing live kick response'));
  data.poses[1][3] = 521 / 120;
  data.poses[1][4] = false;
  assert.ok(errors(data).includes('Missing live kick response'));
});

void test('live launch requires the visible next frame for the second kick and a resumed arena', () => {
  const data = liveTrace();
  data.rows.splice(2);
  data.rendered = 2;
  delete data.marks.resumePresented;
  assert.ok(errors(data).includes('Missing live kick response'));
  assert.ok(errors(data).includes('Missing live resume'));
});

void test('live launch rejects a correctly wired right button when the driver pressed left twice', () => {
  const data = liveTrace();
  data.actions[1][1] = data.physical[1][1] = data.due[1][1] = 'R';
  assert.ok(errors(data).includes('Missing live kick response'));
});

void test('the Free Play replay pins only its opening seed and ignores previews of other levels and modes', () => {
  const p = collector(FREE);
  const shown = { seed: 89 };
  assert.equal(p.preview('fresh', shown), shown);
  assert.equal(p.preview({ freeLevel: 2 }, shown), shown);
  assert.equal(p.boot.seed, FREE.options.seed);
  const mode = { freeLevel: FREE.freeLevel };
  const { value: save } = decodeSave(FURY_SAVE, (key) =>
    key === FREE.key ? FREE.save : null,
  );
  const plan = planRun(mode, save, p.boot.seed);
  const picked = optionsFor(plan, save, p.boot.seed);
  assert.equal(plan.free, true);
  assert.equal(plan.seed, FREE.options.seed);
  assert.equal(picked.tutorial, false);
  assert.equal(picked.resume, null);
  assert.equal(p.preview(mode, picked), FREE.options);
  assert.equal(p.collect().selection, null);
  p.mark('play');
  assert.equal(p.options(picked, plan.free), FREE.options);
  assert.deepEqual(p.collect().selection, { ...picked, free: true });
  assert.deepEqual(
    errors({ ...recording(FREE), selection: p.collect().selection }, FREE),
    [],
  );
  assert.deepEqual([...p.collect().failures], []);
  const other = collector();
  assert.equal(other.boot.seed, undefined);
  assert.equal(other.preview({ freeLevel: 1 }, shown), shown);
});

void test('the historical recording enters Free Play at level one with its original seed and no tutorial', () => {
  assert.equal(FREE.freeLevel, 1);
  assert.equal(FREE.day, undefined);
  assert.deepEqual(FREE.replay.header.options, { seed: 832021923 });
  assert.equal(FREE.opening.stop, 0);
  const data = recording(FREE);
  data.selection.tutorial = false;
  data.selection.resume = null;
  assert.deepEqual(errors(data, FREE), []);
  data.selection.tutorial = 'hints';
  assert.ok(errors(data, FREE).includes('Unexpected launch selection'));
  const prior = { ...FREE, freeLevel: undefined, day: '2026-12-16' };
  assert.throws(() => checkProfileReference([FREE], [prior]), /freeLevel/);
});

void test('a fresh tour profile leaves shortcut and Free Play previews at their chosen stops', () => {
  const p = collector(LIVE);
  const selected = { seed: 17, resume: { seed: 17, stop: 15 } };
  assert.equal(p.preview('challenge', selected), selected);
  assert.equal(p.preview('stroke', selected), selected);
  assert.equal(p.preview({ freeLevel: 16 }, selected), selected);
  assert.deepEqual([...p.collect().failures], []);
});

void test('a wrong mode, wrong seed or short Free Play run cannot pass behind playback', () => {
  const data = recording(FREE);
  data.selection.free = false;
  assert.ok(errors(data, FREE).includes('Unexpected launch selection'));
  data.selection.free = true;
  data.selection.seed++;
  data.last = FREE.end - 1;
  assert.ok(errors(data, FREE).includes('Unexpected launch selection'));
  assert.ok(errors(data, FREE).includes('Incomplete scenario'));
});

void test('a mismatched route and wrong gear fail even when playback injected the expected seed', () => {
  const data = liveTrace();
  data.selection.perks = ['fridge'];
  assert.ok(errors(data).includes('Unexpected launch selection'));
  delete data.selection.perks;
  data.levels[0].route = [];
  assert.ok(errors(data).includes('Unexpected opening state'));
});

void test('Again keeps the original checkpoint and records one death and one more try', () => {
  const data = recording(RETRY);
  Object.assign(data.marks, {
    death: 20000,
    again: 20004,
    control1Presented: 20045,
  });
  data.last = 2;
  const [start, retry] = data.levels;
  assert.equal(start.stop, 8);
  assert.equal(retry.checkpoint.tries, start.checkpoint.tries + 1);
  assert.equal(
    retry.checkpoint.tally.deaths,
    start.checkpoint.tally.deaths + 1,
  );
  assert.deepEqual(errors(data, RETRY), []);
  retry.checkpoint.tally.coins++;
  assert.ok(errors(data, RETRY).includes('Again failed to restore checkpoint'));
  retry.checkpoint.tally.coins--;
  data.selection.resume.tally.coins++;
  assert.ok(errors(data, RETRY).includes('Unexpected launch selection'));
  delete data.marks.control1Presented;
  assert.ok(errors(data, RETRY).includes('Missing retry presentation'));
});

void test('a cancelled New run must return its original checkpoint before Play', () => {
  const route = profileScenario('resume-stop08');
  const trace = recording(route);
  const errors = () => launchSample(trace, route, 60, route.end).errors;
  trace.recovery = { kind: 'cancel', kept: true, restored: true };
  trace.marks.cancelled = 11.5;
  assert.deepEqual(errors(), []);
  trace.marks.cancelled = 19;
  assert.deepEqual(errors(), ['Cancellation did not precede launch']);
  trace.marks.cancelled = 11.5;
  trace.recovery.kept = false;
  assert.deepEqual(errors(), ['Recovery changed the checkpoint']);
});

void test('the opening evidence rejects missing, reversed and unfinished media sets before control', () => {
  const trace = liveTrace();
  trace.marks.mediaSet3 = 12;
  assert.deepEqual(errors(trace), ['Missing or out-of-order media sets']);
  delete trace.marks.mediaSet3;
  assert.deepEqual(errors(trace), ['Missing or out-of-order media sets']);
  trace.marks.mediaSet3 = 16;
  trace.marks.kit = 17;
  assert.deepEqual(errors(trace), ['Missing or out-of-order media sets']);
});

void test('a missing torso must fail once before its retry reaches the original fight', () => {
  const route = profileScenario('resume-stop08');
  const trace = recording(route);
  const errors = () => launchSample(trace, route, 60, route.end).errors;
  trace.recovery = { kind: 'retry', blocked: 1, kept: true, restored: true };
  trace.marks.failed = 14;
  trace.marks.retry = 19;
  // Three sets arrived before the failure. They cannot complete a new ticket.
  trace.marks.retrySet4 = 21;
  trace.marks.retrySet5 = 22;
  assert.deepEqual(errors(), ['Missing or out-of-order media sets']);
  trace.marks.retrySet1 = 13;
  trace.marks.retrySet2 = 20;
  trace.marks.retrySet3 = 21;
  assert.deepEqual(errors(), ['Missing or out-of-order media sets']);
  trace.marks.retrySet1 = 19;
  assert.deepEqual(errors(), []);
  trace.recovery.blocked = 0;
  assert.deepEqual(errors(), ['Missing failure or out-of-order retry']);
  trace.recovery.blocked = 1;
  trace.marks.retry = 45;
  assert.deepEqual(errors(), ['Missing failure or out-of-order retry']);
  trace.marks.retry = 19;
  trace.recovery.restored = false;
  assert.deepEqual(errors(), ['Recovery changed the checkpoint']);
  delete trace.recovery;
  assert.deepEqual(errors(), ['Launch failed']);
});
