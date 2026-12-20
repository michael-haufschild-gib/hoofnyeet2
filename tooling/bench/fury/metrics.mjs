import { verifyOpening } from './evidence.mjs';

const round = (n) => (Number.isFinite(n) ? Math.round(n * 1000) / 1000 : null);

/** Nearest-rank percentiles. A missed launch is absent here and counted separately. */
export function launchDistribution(samples) {
  const values = samples.filter(Number.isFinite).sort((a, b) => a - b);
  const quantile = (fraction) =>
    round(values[Math.ceil(fraction * values.length) - 1]);
  return {
    n: values.length,
    median: quantile(0.5),
    p95: quantile(0.95),
    p99: quantile(0.99),
    max: quantile(1),
  };
}

function pace(source, hz, include = () => true) {
  const rows = [];
  const period = 1000 / hz;
  const intervals = [];
  const stalls = [];
  let missed = 0;
  let segments = 0;
  let previous;
  for (const row of source) {
    if (!include(row)) {
      previous = undefined;
      continue;
    }
    rows.push(row);
    const from = previous;
    previous = row;
    if (!from || from[11] !== row[11]) {
      segments++;
      continue;
    }
    const between = row[0] - from[0];
    intervals.push(between);
    missed += Math.max(0, Math.round(between / period) - 1);
    if (between >= 50)
      stalls.push({ tick: row[8], intervalMs: round(between) });
  }
  const stat = launchDistribution;
  return {
    frames: rows.length,
    segments,
    durationMs: round(intervals.reduce((a, b) => a + b, 0)),
    periodMs: round(period),
    intervalMs: stat(intervals),
    missed,
    missedPercent: round(
      (100 * missed) / Math.max(1, missed + intervals.length),
    ),
    stalls,
    mainMs: stat(rows.map((r) => r[2] + r[3] + r[4] + r[5] + r[6])),
    runnerMs: stat(rows.map((r) => r[2])),
    governorMs: stat(rows.map((r) => r[3])),
    sceneMs: stat(rows.map((r) => r[4])),
    uiMs: stat(rows.map((r) => r[5])),
    submissionMs: stat(rows.map((r) => r[6])),
    tiers: [...new Set(rows.map((r) => r[10]))],
  };
}

// The live driver waits for one pose before sending the next tap.
// A later kick cannot stand in for an earlier dropped response.
function nextSubmission(data, index, hz) {
  const [tick, button, , level] = data.actions[index] ?? [];
  const [, , , at] = data.physical[index];
  const [frame, when, facing, kickAt, moved] = data.poses[index] ?? [];
  if (!moved || when < at || frame < tick || Math.round(kickAt * hz) !== tick)
    return null;
  if (facing !== (button === 'L' ? 1 : -1)) return null;
  const i = data.rows.findIndex(
    (r) => r[9] === level && r[8] === frame && r[1] <= when && r[7] >= when,
  );
  if (i < 0) return null;
  const next = data.rows[i + 1];
  return next?.[9] === level && next[11] === data.rows[i][11] ? next[1] : null;
}

function observePress(data, press, index, hz) {
  const [, button, stamp, at, , level] = press;
  const [tick, action] = data.actions[index] ?? [];
  const expected = data.due.findLast(
    (row) => row[1] === button && row[5] === stamp && row[4] === level,
  )?.[2];
  const error =
    expected === undefined || tick !== expected || action !== button;
  const next = nextSubmission(data, index, hz);
  return {
    tick,
    error: error ? { button, tick, expected: expected ?? null } : null,
    delay: at - stamp,
    lag: next === null ? null : next - stamp,
  };
}

function posesByInput(data, hz) {
  const dispatched = [];
  const wrong = [];
  const lag = [];
  const eligible = [];
  for (const [i, press] of data.physical.entries()) {
    if (press[4]) continue;
    const result = observePress(data, press, i, hz);
    if (result.error) wrong.push(result.error);
    else eligible.push(result.tick);
    dispatched.push(result.delay);
    lag.push(result.lag);
  }
  return {
    eligible,
    wrong,
    dispatchMs: launchDistribution(dispatched),
    nextFrameMs: launchDistribution(lag),
  };
}

function differences(expected, applied) {
  const mismatches = [];
  for (let i = 0; i < Math.max(expected.length, applied.length); i++) {
    const got = applied[i]?.slice(0, 2);
    if (JSON.stringify(expected[i]) !== JSON.stringify(got))
      mismatches.push({ wanted: expected[i] ?? null, got: got ?? null });
  }
  return mismatches;
}

function resumeReset(data, applied) {
  const [tick, command, at] = applied[2] ?? [];
  if (
    command !== 'cancel' ||
    tick !== data.beforeResume + 1 ||
    !(at >= data.marks.resume)
  )
    return null;
  return tick;
}

function actionCheck(data, scenario) {
  const sequence = scenario.replay?.inputs ?? [];
  const through = data.marks.again ? scenario.end : data.last;
  const expected = sequence.filter(([tick]) => tick <= through);
  const applied = data.actions.filter((a) => a[3] === 0);
  const mismatches = scenario.replay ? differences(expected, applied) : [];
  const resumeCancelTick = scenario.replay ? null : resumeReset(data, applied);
  return {
    expected: scenario.replay ? expected.length : data.physical.length,
    applied: applied.length - Number(resumeCancelTick !== null),
    resumeCancelTick,
    dropped: data.lost,
    wrong: mismatches,
    first: applied[0]?.slice(0, 2) ?? null,
    poseChanged: data.poses[0]?.[4] ?? false,
    live: posesByInput(data, scenario.hz),
  };
}

function times(data) {
  const m = data.marks;
  const field = data.starts.find(([, at]) => at >= m.entry0);
  return {
    firstCode: round(m.app),
    title: round(m.title),
    titleToPress: round(m.start - m.title),
    guide: round(m.play - m.start),
    cancel: round(m.cancelled - m.start),
    failure: round(m.failed - m.play),
    retry: round(m.control0Presented - m.retry),
    play: round(m.play),
    kit: round(m.kit),
    control: round(m.control0Presented),
    controlDraw: round(m.control0Draw),
    playToControl: round(m.control0Presented - m.play),
    titleToControl: round(m.control0Presented - m.title),
    firstPose: round(m.pose),
    kick: round(m.kick),
    kickPresented: round(m.kickPresented),
    reachable: round(m.reachable),
    hit: round(m.hit),
    hitPresented: round(m.hitPresented),
    hitDelay: round(m.hitPresented - m.hit),
    scheduled: round(field?.[1]),
    sourceStartEstimate: round(field?.[2]),
    mixerLatency: round(field?.[4]),
    outputLatency: round(field?.[5]),
    onsetEstimate:
      field && field[6] !== 'wall'
        ? round(field[2] + field[4] + field[5])
        : null,
    again: round(m.control1Presented - m.again),
    resume: round(m.resumePresented - m.resume),
  };
}

function checkImpact(data, scenario, notes) {
  const hit = data.events.find((e) => e[1] === 'hit');
  if (
    scenario.replay &&
    scenario.impact &&
    (data.marks.again || data.last >= scenario.impact) &&
    hit?.[0] !== scenario.impact
  )
    notes.push('First impact diverged from recording');
  if (data.marks.hit && !data.marks.hitPresented) notes.push('Unpresented hit');
}

function checkControls(scenario, input, notes) {
  if (input.dropped || input.wrong.length || input.live.wrong.length)
    notes.push('Input loss or incorrect tick');
  if (input.expected !== input.applied)
    notes.push('Wrong number of applied presses');
  if (!scenario.replay && input.applied < 2)
    notes.push('Live proof missing a press');
  if (input.applied && !input.poseChanged) notes.push('No first pose change');
}

function errs(data, scenario, input, ticks) {
  const notes = [...data.faults];
  if (!data.marks.control0Presented) notes.push('No presented controls');
  if (data.visibility !== 'visible') notes.push('Page was hidden');
  const captured = data.rows.length + (data.maintenance?.length ?? 0);
  if (data.rendered > data.rows.length || data.callbacks > captured)
    notes.push('Truncated frame recording');
  verifyOpening(data, scenario, input, ticks, notes);
  checkControls(scenario, input, notes);
  checkImpact(data, scenario, notes);
  return notes;
}

// Phase events occur during the runner call. Its final tick determines
// the image submitted that frame, even for multiple ticks per callback.
function classify(data, rows) {
  const phases = data.events.filter(
    ([, type, , at]) =>
      type === 'phase' && at < (data.marks.entry1 ?? Infinity),
  );
  const result = new Map();
  let phase = data.levels[0]?.phase;
  let index = 0;
  for (const row of rows) {
    while (index < phases.length && phases[index][0] <= row[8])
      phase = phases[index++][2];
    result.set(row, phase);
  }
  return result;
}

function maintenanceCosts(rows = []) {
  const work = { capped: [], covered: [], paused: [], pausedDraw: [] };
  for (const row of rows) work[row[12]].push(row[7] - row[1]);
  return {
    cappedMs: launchDistribution(work.capped),
    coveredMs: launchDistribution(work.covered),
    pausedMs: launchDistribution(work.paused),
    pausedDrawMs: launchDistribution(work.pausedDraw),
  };
}

function sameWindow(work, row, start) {
  if (!row || row[9] !== work[9] || row[11] !== work[11]) return false;
  return !(work[1] < start && row[1] >= start);
}

// A capped callback still pays for the runner, UI and render maintenance.
// Charge that work to its next picture without moving either timestamp.
function presentationCosts({ rows, marks, maintenance = [] }) {
  const costs = rows.slice();
  const start = marks.control0Presented;
  for (const work of maintenance) {
    const i = work[13];
    const row = costs[i];
    if (work[12] !== 'capped' || !sameWindow(work, row, start)) continue;
    if (row === rows[i]) costs[i] = row.slice();
    for (let k = 2; k <= 6; k++) costs[i][k] += work[k];
  }
  return costs;
}

function frameWindows(data, hz) {
  const { control0Presented, death, resume } = data.marks;
  const end = death ?? resume ?? Infinity;
  const startup = [];
  const active = [];
  for (const row of presentationCosts(data)) {
    if (row[9] !== 0 || row[1] >= end) continue;
    if (row[1] >= control0Presented) active.push(row);
    else startup.push(row);
  }
  const phase = classify(data, active);
  const cutoff = control0Presented + 10000;
  const first10 = pace(active, hz, (r) => r[1] < cutoff);
  first10.complete = active.some(
    (r) => r[1] >= cutoff && r[11] === active[0][11],
  );
  return {
    maintenance: maintenanceCosts(data.maintenance),
    startup: pace(startup, hz),
    first10,
    all: pace(active, hz),
    wave: pace(active, hz, (r) => phase.get(r) === 'wave'),
    boss: pace(active, hz, (r) => phase.get(r) === 'boss'),
  };
}

/** Pace stage submissions at the expected presentation rate. Panel scanout and speaker onset require external probes. */
export function launchSample(data, scenario, hz, ticks) {
  const input = actionCheck(data, scenario);
  return {
    name: scenario.name,
    recovery: data.recovery,
    source: scenario.replay ? 'recording' : 'live',
    screen: data.screen,
    graphics: data.graphics,
    startedAt: data.startedAt,
    ms: times(data),
    input,
    levels: data.levels,
    scriptedHitTick: scenario.impact,
    firstHitTick: data.events.find((e) => e[1] === 'hit')?.[0] ?? null,
    frames: frameWindows(data, hz),
    clock: {
      ...data.clock,
      errorMs: launchDistribution(data.heard),
      audibleGaps: null,
    },
    memory: data.peak,
    pressure: data.pressures.length,
    resources: data.resources.length,
    missing: data.failures,
    errors: errs(data, scenario, input, ticks),
  };
}
